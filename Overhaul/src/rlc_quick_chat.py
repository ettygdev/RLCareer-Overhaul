"""Opt-in quick-chat tactics for the local human's team."""
import json
import math
import os
from pathlib import Path
from queue import Empty, Full, Queue
from threading import Thread
import time

from rlbot.flat import AirState, ControllerState, MatchPhase

_launch = os.environ.get("RLC_INVENTORY_LAUNCH_TOKEN")
_tactics = os.environ.get("RLCAREER_TACTICS")
_dir = Path(_tactics).parent if _launch and _tactics else None
_settings = None
_strategies = {}
_party = frozenset()
_team_plan = None
_default_plan = ''
_worker = None
_outbox = Queue(maxsize=1)
_next_announcement = 0.0
_last_announcement = None
_team_call = None


def _read_session():
    try:
        token, enabled, calls, expires = (_dir / "inventory-quick-chat.tsv").read_text(encoding="utf-8").splitlines()[0].split()
        match = (_dir / "inventory-cameras.tsv").read_text(encoding="utf-8").splitlines()[0].split()
        ranked = len(match) == 8 and match[7] == "ranked"
        # A played match has one human and an odd number of bots.
        # An even roster is a spectator match and has no teammate to command.
        supported = match[2] in ("1", "3", "5")
        if token == _launch and enabled == "1" and int(expires) >= time.time() * 1000 and match[0].startswith(token + "-") and supported:
            return calls == "1", match[0], ranked
    except (OSError, ValueError, IndexError):
        pass
    return None


def _read_command(match):
    try:
        target, deadline, group, action = (_dir / "inventory-quick-command.txt").read_text(encoding="utf-8").split()
        if target == match and int(deadline) >= time.time() * 1000:
            return group, action, deadline
    except (OSError, ValueError):
        pass
    return None


def _run_io():
    global _team_call
    global _settings, _next_announcement, _last_announcement, _strategies, _party, _team_plan, _default_plan
    try:
        from rlc_bot_style import _reload_profiles
    except ImportError:
        _reload_profiles = None
    session = None
    next_session = 0.0
    strategy_file = _dir / "inventory-strategies.json"
    strategy_stamp = None
    last_play = None
    while True:
        now = time.monotonic()
        if now >= next_session:
            next_session = now + 0.25
            session = _read_session()
            if _reload_profiles:
                _reload_profiles()
            try:
                stamp = strategy_file.stat().st_mtime_ns
                if strategy_stamp != stamp:
                    payload = json.loads((_dir / "inventory-strategies.json").read_text(encoding="utf-8"))
                    if payload.get("token") != _launch:
                        payload = {}
                    _strategies = {plan["id"]: plan for plan in payload.get("strategies", ())}
                    _party = frozenset(name.casefold() for name in payload.get("party", ()))
                    preference = payload.get("activeStyle", "")
                    if preference != _default_plan:
                        _default_plan, _team_plan = preference, None
                    strategy_stamp = stamp
            except (OSError, ValueError, TypeError, KeyError, AttributeError):
                strategy_stamp = None
        selection = _read_command(session[1]) if session else None
        _team_call = _read_team_call(session[1]) if session and session[0] and not selection else None
        if _team_plan and (not session or _team_plan[0] != session[1]):
            _team_plan = None
        if session and selection and selection[0] != "1":
            command = selection[1]
            signature = session[1], command
            if signature != last_play:
                if command == "play-reset":
                    _team_plan = session[1], ""
                elif command.startswith("play") and command in _strategies:
                    _team_plan = signature
            last_play = signature
        else:
            last_play = None
        _settings = (session[0], selection, session[1], session[2]) if session else None
        try:
            match, name, message, reply = _outbox.get(timeout=0.025 if session else 0.15)
        except Empty:
            continue
        if reply and _read_command(match) != reply:
            continue
        if session and session[0] and match == session[1] and _write_announcement(match, name, message, 1.7 if reply else 4):
            sent_at = time.monotonic()
            _last_announcement = match, name, message, sent_at
            _next_announcement = sent_at + 4


def _refresh():
    global _worker
    if _dir is not None and (_worker is None or not _worker.is_alive()):
        _worker = Thread(target=_run_io, name="Overhaul Quick Chat", daemon=True)
        _worker.start()
    return _settings


def kickoff_slots(packet, indexes, ball):
    """Match the live spawn spots to the editor's five kickoff positions."""
    spawns = ((2048, -2560), (-2048, -2560), (256, -3840), (-256, -3840), (0, -4608))
    slots = {}
    for index in indexes:
        pos = packet.players[index].physics.location
        x, y = pos.x - ball.x, pos.y - ball.y
        i = min(range(len(spawns)), key=lambda n: math.hypot(x-spawns[n][0], y-spawns[n][1]))
        sx, sy = spawns[i]
        if math.hypot(x-sx, y-sy) > 400 or i in slots.values():
            return {}
        slots[index] = i
    return slots


def kickoff_formation(packet, indexes, ball):
    return "".join(str(i) for i in sorted(kickoff_slots(packet, indexes, ball).values()))


def capture_kickoff_order(bot, packet, order, ball):
    slots = kickoff_slots(packet, order, ball)
    bot.rlc_kick_bot_order = tuple(i for i in order if packet.players[i].is_bot)
    bot.rlc_kick_formation = "".join(str(i) for i in sorted(slots.values()))
    bot.rlc_kick_order = [(i, slots.get(i), packet.players[i].physics.location.x) for i in order]


def apply_kickoff_taker(bot, packet):
    plan = custom_kickoff(bot)
    order = getattr(bot, "rlc_kick_order", ())
    if not plan or not order or bot.kick_call != plan.get("base"):
        return
    # Reassign only during the run-up so both drivers start the same call.
    if packet.match_info.frame_num - bot.kick_go > 24:
        return
    choice = plan.get("taker", "native")
    if choice in ("car1", "car2", "car3"):
        position = int(choice[-1]) - 1
        selected = order[position] if position < len(order) else order[0]
    elif choice == "left":
        selected = max(order, key=lambda car: car[2])
    elif choice == "right":
        selected = min(order, key=lambda car: car[2])
    elif choice in ("0", "1", "2", "3", "4"):
        selected = next((car for car in order if car[1] == int(choice)), order[0])
    else:
        selected = order[0]
    second_choice = plan.get("coTaker")
    secondary = None
    if second_choice in ("car1", "car2", "car3"):
        position = int(second_choice[-1]) - 1
        if position < len(order) and order[position] != selected:
            secondary = order[position]
    assigned = [selected]
    if secondary is not None:
        assigned.append(secondary)
    assigned.extend(car for car in order if car not in assigned)
    place = next(i for i, car in enumerate(assigned) if car[0] == bot.index)
    bot.kick_role = bot.kick_place = min(place, 2)
    bot.kick_mates = tuple(car[2] for car in assigned[1:])
    bot.rlc_kick_assigned_order = bot.kick_go, tuple(car[0] for car in assigned)
    bot.rlc_kick_second_taker = (bot.kick_go, secondary[0]) if secondary is not None else None


def custom_kickoff(bot):
    settings = _refresh()
    if not settings or bot.team != 0:
        return None
    _, selection, match, ranked = settings
    # The call belongs to the current native kickoff, including its follow-through.
    key = match, getattr(bot, "kick_go", None), getattr(bot, "index", -1)
    if key[1] is None:
        return None
    builtins = ("speedflip", "cheat", "fake", "delay", "spanish", "wall", "dir_left", "dir_right")
    if selection and selection[0] == "1":
        action = selection[1]
        plan = {"base": action} if action in builtins else _strategies.get(action) if not ranked or _party else None
        if action == "go" and getattr(bot, "rlc_kick_bot_order", ()):
            # An explicit request overrides the usual human-first spawn order.
            first_bot = bot.rlc_kick_bot_order[0]
            place = next(i for i, car in enumerate(bot.rlc_kick_order) if car[0] == first_bot)
            plan = {"base": "speedflip", "taker": "car" + str(place + 1)}
        elif action in ("hold", "follow", "boost", "got"):
            bot.rlc_kick_plan = None
        if plan and plan.get("base") in builtins:
            formation = getattr(bot, "rlc_kick_formation", "")
            plan = {**plan, **plan.get("variants", {}).get(formation, {})}
            bot.rlc_kick_plan = key, plan
    saved = getattr(bot, "rlc_kick_plan", None)
    return saved[1] if saved and saved[0] == key else None


def kickoff_position(bot):
    plan = custom_kickoff(bot)
    role = {1: "second", 2: "third"}.get(bot.kick_role)
    if not plan or role is None or plan.get(role) != "position":
        return None
    return plan.get(role + "X", 0), plan.get(role + "Y", -2600)


def second_kickoff_taker(bot):
    return getattr(bot, "rlc_kick_second_taker", None) == (bot.kick_go, bot.index)


def hood_kickoff(bot, me, ball, frame, state):
    """Single jump into a centered 50, then save the dodge for landing."""
    from rlc_advanced_moves import air_controls, basis, flip_available

    b, pos, vel = ball.location, me.physics.location, me.physics.velocity
    distance, alignment, closing = _approach(me.physics, b.x, b.y)
    started = state.get("hood_jump_at")
    if started is None:
        if state.get("hit") or me.air_state != AirState.OnGround or alignment < .88 or closing < 510:
            return None
        if bot.kick_run_from is None or frame - bot.kick_run_from < 45:
            return None
        if not 155 < distance < min(335, 130 + closing*.096):
            return None
        state["hood_jump_at"] = frame
        return ControllerState(jump=True)
    elapsed = frame-started
    if elapsed < 4:
        return ControllerState(jump=True)
    if state.get("hood_dash") or elapsed > 70:
        return None
    if me.air_state != AirState.InAir:
        return ControllerState() if elapsed < 10 else None
    front, _, up = basis(me.physics.rotation)
    # Keep the bonnet square through contact and release jump before the dash.
    pitch = .17 if state.get("hit") or elapsed >= 20 and vel.z < 0 else 0
    heading = (front[0],front[1],pitch)
    if pitch and vel.z < -55 and 21 < pos.z < 105 and up[2] > .85 and flip_available(me):
        rear = max(0, pos.z - 18 - 43 * max(0, front[2]))
        landing = (vel.z + math.sqrt(vel.z*vel.z + 1300*rear)) / 650
        if 0 < landing <= .035 and .065 < front[2] < .38:
            state["hood_dash"] = True
            return ControllerState(throttle=1, jump=True, pitch=-1)
    return ControllerState(**air_controls(me,heading,(0,0,1)))


KICKOFF_BOOSTS = {
    "back-left": (3072, -4096), "back-right": (-3072, -4096),
    "mid-left": (3584, 0), "mid-right": (-3584, 0),
    "front-left": (3072, 4096), "front-right": (-3072, 4096),
}


def kickoff_boost(action, side):
    if action == "pad":
        return side * 3072, -4096
    if action == "midboost":
        return side * 3584, 0
    return KICKOFF_BOOSTS.get(action)


def live_full_pad(bot, packet, target):
    pads = getattr(getattr(bot, "field_info", None), "boost_pads", ()) or ()
    states = getattr(packet, "boost_pads", ()) or ()
    if len(pads) == len(states):
        for pad, status in zip(pads, states):
            if pad.is_full_boost and _distance(pad.location, *target) < 280:
                return ((pad.location.x, pad.location.y) if status.is_active else None), True
    return target, False


def kickoff_route(plan, role):
    name = ("taker", "second", "third")[role]
    steps = []
    for i in (1,2):
        key = name + "Step" + str(i)
        step = plan.get(key)
        if step in ("pad", "midboost", "goal", "up") or step in KICKOFF_BOOSTS:
            steps.append(step)
        elif step == "position":
            steps.append((plan.get(key+"X",0),plan.get(key+"Y",-2200)))
    if role:
        initial = plan.get(name, "up" if role == 1 else "goal")
        if steps or initial in KICKOFF_BOOSTS:
            steps.insert(0, initial)
    return steps


def drive_kickoff_route(bot, packet, me, ball, frame, state):
    route = state["route"]
    plan = state["plan"]
    pos, side = me.physics.location, state["side"]
    look = (ball.location.x, ball.location.y)
    step = state.get("route_step", 0)
    if look[1] < -3400:
        state["route_step"] = len(route)
        return None  # release the bot to defend an immediate threat
    while step < len(route):
        action = route[step]
        started = state.setdefault("route_started", frame)
        target = kickoff_boost(action, side)
        if target is not None:
            target, verified_pad = live_full_pad(bot,packet,target)
            if (target is not None and me.boost < 95 and frame-started < 295
                    and (verified_pad or _distance(pos,*target) > 100)):
                return bot.drive_to(me,target,look,park=False)
        elif isinstance(action,tuple) or action in ("up","goal","position"):
            role = "second" if state["role"] == 1 else "third"
            if isinstance(action,tuple):
                target = action
            elif action == "position":
                target = plan.get(role+"X",0),plan.get(role+"Y",-2600)
            elif action == "up":
                target = side*290, -plan.get("cheat_y",1600)
            else:
                target = (0,-4200)
            distance = _distance(pos,*target)
            if frame-started < 295:
                if distance > 240:
                    state.pop("route_arrived",None)
                    return bot.kick_drive(me,target,look)
                arrived = state.setdefault("route_arrived",frame)
                if step+1 == len(route) and frame-arrived < 90:
                    return bot.kick_drive(me,target,look)
        step += 1
        state["route_step"] = step
        state.pop("route_started",None)
        state.pop("route_arrived",None)
    return None


def kickoff_sequence(bot, packet):
    """Run the selected contact and short follow-up, then return to the bot policy."""
    if bot.team != 0 or not 0 <= bot.index < len(packet.players) or not packet.balls:
        return None
    info = packet.match_info
    if info.match_phase not in (MatchPhase.Active, MatchPhase.Kickoff):
        bot.rlc_kick_sequence = None
        return None
    frame = info.frame_num
    if second_kickoff_taker(bot):
        if (bot.kick_touched_at is None and not bot.kick_done and frame-bot.kick_go < 260
                and packet.players[bot.index].demolished_timeout <= 0):
            return bot.kick_taker(packet, "speedflip")
        return None
    plan = custom_kickoff(bot)
    state = getattr(bot, "rlc_kick_sequence", None)
    if plan and bot.kick_go is not None and bot.kick_role is not None:
        contact, exit_move, follow = plan.get("contact"), plan.get("exit"), plan.get("followup")
        route = kickoff_route(plan,bot.kick_role)
        if route or contact in ("hood50", "sideflip", "mawkzy", "fake50") or kickoff_boost(exit_move, 1) or follow in ("receive", "returnPass"):
            if not state or state["go"] != bot.kick_go:
                assigned = getattr(bot, "rlc_kick_assigned_order", (None, ()))
                state = {"go": bot.kick_go, "plan": plan, "role": bot.kick_role, "route": route,
                         "taker": assigned[1][0] if assigned[0] == bot.kick_go and assigned[1] else None,
                         "size": bot.kick_size, "side": 1 if bot.kick_spawn[0] >= 0 else -1}
                bot.rlc_kick_sequence = state
    if not state or frame - state["go"] > (760 if state.get("route") else 430):
        return None
    me = packet.players[bot.index]
    if me.demolished_timeout > 0:
        return None
    ball = packet.balls[0].physics
    b = ball.location
    pos = me.physics.location
    touched = math.hypot(b.x, b.y) > 24 or info.match_phase == MatchPhase.Active and bool(state.get("hit"))
    if touched:
        state["hit"] = True
        state.setdefault("hit_frame", frame)
    role, plan = state["role"], state["plan"]
    fake = plan.get("contact") == "fake50" and state["size"] >= 2
    side = {"left": 1, "right": -1}.get(plan.get("midSide"), state["side"])
    exit_boost = kickoff_boost(plan.get("exit"), side)
    route = state.get("route")
    if route and role != 0:
        if me.air_state != AirState.OnGround:
            return None
        return drive_kickoff_route(bot,packet,me,ball,frame,state)
    if role == 0:
        if exit_boost:
            exit_boost, _ = live_full_pad(bot,packet,exit_boost)
            if exit_boost is None:
                state["boost_done"] = True
        if plan.get("contact") == "hood50":
            controls = hood_kickoff(bot,me,ball,frame,state)
            if controls is not None:
                return controls
        if fake and not touched:
            distance = _distance(pos, b.x, b.y)
            if distance > plan.get("fakeDistance", 1150) and not state.get("peeling"):
                return bot.kick_steer(me, (b.x, b.y), boost=distance > 1950)
            state["peeling"] = True
            return bot.drive_to(me, exit_boost or (side*1450,-2300),
                                (b.x,b.y), park=False)
        if touched and exit_boost and not state.get("boost_done"):
            if b.y < -3700 or me.boost >= 90 or _distance(pos,*exit_boost) < 225:
                state["boost_done"] = True
            elif me.air_state == AirState.OnGround:
                return bot.drive_to(me, exit_boost, (b.x,b.y), park=False)
        if touched and route and me.air_state == AirState.OnGround:
            return drive_kickoff_route(bot,packet,me,ball,frame,state)
        if not touched and plan.get("contact") in ("sideflip", "mawkzy"):
            distance, alignment, closing = _approach(me.physics,b.x,b.y)
            started = state.get("jump_at")
            if started is not None:
                elapsed = frame-started
                if elapsed < 5:
                    return ControllerState(throttle=1, jump=True)
                if elapsed < 10:
                    return ControllerState(throttle=1)
                if elapsed < 14:
                    return ControllerState(throttle=1, jump=True, pitch=-.36, yaw=state["yaw"])
                return None
            if (bot.kick_run_from is not None and frame-bot.kick_run_from >= 45
                    and me.air_state == AirState.OnGround and 235 < distance < 490 and alignment > .86 and closing > 720):
                yaw = me.physics.rotation.yaw
                lateral = -(b.x-pos.x)*math.sin(yaw)+(b.y-pos.y)*math.cos(yaw)
                if abs(lateral) < 25:
                    lateral = state["side"]
                state["jump_at"], state["yaw"] = frame, math.copysign(.92,lateral)
                return ControllerState(throttle=1, jump=True)
        return None

    follow = plan.get("followup")
    if role != 1 or follow not in ("receive", "returnPass") or me.air_state != AirState.OnGround:
        return None
    if not touched:
        return bot.kick_drive(me, (pos.x*.15,-plan.get("cheat_y",1600)), (b.x,b.y))
    if frame-state["hit_frame"] > 250 or b.z > 170 or b.y < -3400:
        return None
    from rlc_advanced_moves import ball_path, dot, shot_normal, unit, vector
    from rlc_bot_style import BotStyle
    x,y,z = ball_path(ball,.18)
    distance = _distance(pos,x,y)
    if distance > 1800 or z > 170:
        return None
    if follow == "returnPass" and state["taker"] is not None and state["taker"] < len(packet.players):
        mate = packet.players[state["taker"]]
        mp,mv = mate.physics.location,mate.physics.velocity
        tx,ty = mp.x+.38*mv.x,mp.y+.38*mv.y
        lane = (tx-x,ty-y,0)
        length = math.hypot(*lane)
        if mate.team == me.team and mate.demolished_timeout <= 0 and 490 < length < 2250 and ty > -2800 and distance < 720:
            route = unit(lane)
            front = unit((x-pos.x,y-pos.y,0))
            clear = True
            for other in packet.players:
                if other.team == me.team or other.demolished_timeout > 0:
                    continue
                op,ov = other.physics.location,other.physics.velocity
                delta = (op.x+ov.x*.20-x,op.y+ov.y*.20-y,0)
                along = max(0,min(length,dot(delta,route)))
                if math.hypot(delta[0]-along*route[0],delta[1]-along*route[1]) < 420:
                    clear = False
                    break
            if clear and dot(front,route) > .46:
                aim = BotStyle.contact_aim(me,ball,x,y,shot_normal(route,vector(ball.velocity),speed=1200),distance)
                if aim is not None:
                    return ControllerState(**aim)
    if distance < 240:
        return None
    return bot.kick_drive(me,(x,y),(b.x,b.y))


def _steal_boost(bot, packet, me, ball):
    pos = me.physics.location
    if ball.location.y < 800 or pos.y < -350 or me.boost > 80:
        return None
    pads = getattr(getattr(bot, "field_info", None), "boost_pads", ())
    candidates = [
        pad.location for pad, state in zip(pads or (), packet.boost_pads)
        if pad.is_full_boost and state.is_active and pad.location.y > 2100
        and _distance(pos, pad.location.x, pad.location.y) < 2200
    ]
    if not candidates:
        return None
    pad = min(candidates, key=lambda spot: _distance(pos, spot.x, spot.y))
    return bot.drive_to(me, (pad.x, pad.y), (ball.location.x, ball.location.y), park=False)


def _announce(match, name, message, reply=None):
    global _next_announcement
    now = time.monotonic()
    if not reply and now < _next_announcement:
        return False
    try:
        _outbox.put_nowait((match, name, message, reply))
    except Full:
        return False
    _next_announcement = max(_next_announcement, now + 1)
    return True


def _write_announcement(match, name, message, cooldown=6):
    file = _dir / "inventory-quick-bot.txt"
    lock = _dir / "inventory-quick-bot.lock"
    try:
        if file.exists() and time.time() - file.stat().st_mtime < cooldown:
            return False
        # A terminated process can leave its exclusive file behind indefinitely.
        if lock.exists() and time.time() - lock.stat().st_mtime > 15:
            lock.unlink()
        lock_handle = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except OSError:
        return
    try:
        now = int(time.time() * 1000)
        if file.exists() and now / 1000 - file.stat().st_mtime < cooldown:
            return False
        temporary = file.with_suffix("." + str(os.getpid()) + ".tmp")
        clean = " ".join(str(name).split())[:48]
        temporary.write_text(f"{match} {now}\n{clean}\n{message}\n", encoding="utf-8")
        os.replace(temporary, file)
        return True
    except OSError:
        pass
    finally:
        os.close(lock_handle)
        try:
            lock.unlink()
        except OSError:
            pass


def _distance(pos, x, y):
    return math.hypot(pos.x - x, pos.y - y)



def _approach(car, target_x, target_y):
    pos, vel = car.location, car.velocity
    dx, dy = target_x - pos.x, target_y - pos.y
    distance = max(math.hypot(dx, dy), 1.0)
    yaw = car.rotation.yaw
    alignment = (math.cos(yaw) * dx + math.sin(yaw) * dy) / distance
    closing_speed = (vel.x * dx + vel.y * dy) / distance
    return distance, alignment, closing_speed



def _project(physics, seconds):
    pos, vel = physics.location, physics.velocity
    return pos.x + vel.x * seconds, pos.y + vel.y * seconds


def _bump_run(physics, opponents, ball_target):
    _, ball_heading, ball_speed = _approach(physics, *ball_target)
    for opponent in opponents:
        if opponent.physics.location.z > 175:
            continue
        target = _project(opponent.physics, 0.22)
        distance, heading, closing = _approach(physics, *target)
        if (distance < 1300 and heading > 0.88 and closing > 580
                and math.hypot(target[0] - ball_target[0], target[1] - ball_target[1]) > 510
                and (heading > ball_heading + 0.13 or closing > ball_speed + 330)):
            return True
    return False


def _opponent_contests(opponents, ball_target, seconds):
    for opponent in opponents:
        distance, alignment, closing = _approach(opponent.physics, *ball_target)
        touch = opponent.latest_touch
        if distance < 980 and (
            distance < 310 or (alignment > 0.6 and closing > 280)
            or (touch is not None and 0 <= seconds - touch.game_seconds < 0.75)
        ):
            return True
    return False


def _bump_assignment(bots, opponents):
    choices = []
    for index, player in bots:
        if player.boost < 20 or player.physics.location.z >= 175:
            continue
        for opponent in opponents:
            pos = opponent.physics.location
            if pos.y <= -800 or pos.z >= 175:
                continue
            target = _project(opponent.physics, 0.25)
            target = (max(-3850, min(3850, target[0])), max(-4900, min(4900, target[1])))
            distance, heading, _ = _approach(player.physics, *target)
            if distance < 2100:
                choices.append((distance + 380 * (1 - heading), index, target))
    return min(choices) if choices else None

def _read_team_call(match):
    # All local teammates share the HUD notification, even across RLBot processes.
    try:
        lines = (_dir / "inventory-quick-bot.txt").read_text(encoding="utf-8").splitlines()
        owner, stamp = lines[0].split()
        age = time.time() * 1000 - int(stamp)
        if owner == match and 0 <= age < 1900 and len(lines) == 3:
            return owner, lines[1], lines[2], int(stamp)
    except (OSError, ValueError, IndexError):
        pass
    return None


def _team_response(bot, packet, me, bots, human, match, ball, danger):
    call = _team_call
    if not call or call[0] != match or not 0 <= time.time()*1000-call[3] < 1900:
        return None
    speakers = [i for i, car in bots if " ".join(car.name.split())[:48] == call[1]]
    if len(speakers) != 1 or speakers[0] == bot.index or danger:
        return None
    message = call[2]
    b = ball.location
    pos = me.physics.location
    look = b.x, b.y
    # Cancel an old instruction on a new touch. Never answer a call with another call.
    if getattr(bot, "rlc_heard", None) != call:
        bot.rlc_heard = call
        bot.rlc_touch = max((getattr(getattr(p, "latest_touch", None), "game_seconds", -1)
                             for p in packet.players), default=-1)
    if any(getattr(getattr(p, "latest_touch", None), "game_seconds", -1)>bot.rlc_touch for p in packet.players):
        return None
    distance = _distance(pos, *look)
    if distance < 440:
        return None
    if message in ("I got it!", "Challenging!", "Cover me!", "Need boost!"):
        if message == "Need boost!" and b.y > 0:
            return None
        target = (max(-1350, min(1350, b.x*.32)), max(-4050, min(1200, b.y-1950)))
    elif message == "Go center!":
        target = (0, max(-1500, min(3840, b.y+450)))
    elif message in ("Go for it!", "Take the shot!", "Passing!", "Passing mid!"):
        if b.z > 270 or _distance(human.physics.location, *look) < min(1100, distance*.8):
            return None
        target = _project(ball, min(.65,distance/1900))
        target = max(-3780,min(3780,target[0])), max(-4550,min(4550,target[1]))
        if message.startswith("Passing") and _distance(pos,*target)>distance+250:
            return None
        return True, bot.drive_to(me, target, target, park=False)
    elif message == "Rotating!" and b.y > -2000:
        target = (950 if b.x<0 else -950, max(-2850,min(2400,b.y-850)))
    else:
        return None
    return True, bot.drive_to(me, target, look)


def _read_play(bot, packet, me, human, nearest, danger):
    physics = me.physics
    pos, vel = physics.location, physics.velocity
    ball = packet.balls[0].physics
    b, bv = ball.location, ball.velocity
    touch = me.latest_touch
    if touch is not None and 0 <= packet.match_info.seconds_elapsed - touch.game_seconds < 0.65:
        # A pass requires our recent touch and a plausible receiver along the
        # outgoing ball path. A clear or a shot towards goal isn't a pass.
        opponent_touch = any(p.team != me.team and p.latest_touch is not None
                             and p.latest_touch.game_seconds >= touch.game_seconds for p in packet.players)
        target_x, target_y = b.x + 0.65 * bv.x, b.y + 0.65 * bv.y
        toward_goal = bv.y > 900 and abs(b.x + (5120 - b.y) * bv.x / bv.y) < 1000
        if not opponent_touch and not toward_goal and math.hypot(bv.x, bv.y) > 650 and b.z < 410:
            for index, player in enumerate(packet.players):
                if index == bot.index or player.team != me.team or player.demolished_timeout > 0:
                    continue
                receiver = player.physics.location
                if (_distance(receiver, target_x, target_y) < 1000
                        and _distance(receiver, b.x, b.y) > 575):
                    if abs(b.x) > 1250 and abs(target_x) < abs(b.x) - 600 and abs(target_x) < 1600:
                        return "Passing mid!"
                    return "Passing!"
    ball_target = _project(ball, 0.23)
    distance, alignment, closing = _approach(physics, *ball_target)
    human_dist, human_heading, human_closing = _approach(human.physics, *ball_target)
    opponents = [p for p in packet.players if p.team != me.team and p.demolished_timeout <= 0]
    if danger and pos.y < b.y + 300 and pos.y < -2200 and (closing > 325 or vel.y < -450):
        return "Defending!"
    if not danger and b.z < 300:
        # Ask for support before the touch, once the dribble or break is established.
        if bot.index == nearest and distance < 1100 and alignment > .62 and closing > 240 and human_dist > 850:
            if abs(b.x) > 2050 and b.y > 1150:
                return "Go center!"
            if b.y < -1000 and any(_distance(p.physics.location, *ball_target)<1400 for p in opponents):
                return "Cover me!"
        if getattr(me, "boost", 100) < 10 and distance > 1550 and pos.y > b.y and vel.y < -400:
            return "Need boost!"
        if abs(b.x)<1350 and b.y>2400 and distance>1650 and human_dist>700 and abs(bv.y)<650:
            if any(i!=bot.index and p.team==me.team and p.demolished_timeout<=0 and
                   _distance(p.physics.location, *ball_target)<1250 for i,p in enumerate(packet.players)):
                return "Take the shot!"
    if _bump_run(physics, opponents, ball_target):
        return "Bumping!"
    if (bot.index == nearest and distance < 1150 and alignment > 0.76 and closing > 420
            and human_dist > distance + 230 and b.z < 330):
        return ("Challenging!" if _opponent_contests(opponents, ball_target, packet.match_info.seconds_elapsed)
                else "I got it!")
    if vel.y < -580 and (alignment < 0.35 or closing < 140) and distance > 550:
        if bot.index == nearest and human_dist < 1200 and human_heading > 0.65 and human_closing > 370:
            return "Go for it!"
        return "Rotating!"
    return ""

def quick_role(bot, packet, me):
    """Return (handled, controls). None controls lets the underlying bot take the ball."""
    settings = _refresh()
    phase = packet.match_info.match_phase
    if settings is None or phase not in (MatchPhase.Active, MatchPhase.Kickoff) or bot.team != 0 or not packet.balls:
        return False, None
    allies = [(i, p) for i, p in enumerate(packet.players) if p.team == bot.team and p.demolished_timeout <= 0]
    humans = [(i, p) for i, p in allies if not p.is_bot]
    bots = [(i, p) for i, p in allies if p.is_bot]
    if len(humans) != 1 or not any(i == bot.index for i, _ in bots):
        return False, None
    calls, selection, match, ranked = settings
    ball = packet.balls[0].physics
    b = ball.location
    look = (b.x, b.y)
    position = me.physics.location
    nearest, _ = min(bots, key=lambda entry: (_distance(entry[1].physics.location, *look), entry[0]))
    group = "1" if phase == MatchPhase.Kickoff else "0"

    if getattr(bot, "quick_call_match", None) != match:
        bot.quick_call_match = match
        bot.quick_candidate = ("", 0.0)
        bot.quick_call_history = {}
        bot.quick_sample_at = 0.0

    def say(text, sustained=False):
        if not calls or not text:
            if sustained:
                bot.quick_candidate = ("", 0.0)
            return
        now = time.monotonic()
        # Direct acknowledgements have priority over unsolicited chatter. One attempt per order.
        if not sustained and selection and len(selection) == 3 and selection[1] not in _strategies:
            key = match, selection
            if getattr(bot, "quick_answered", None) != key and _announce(match, me.name, text, selection):
                bot.quick_answered = key
            return
        sent = _last_announcement
        if sent and sent[0] == match and sent[1] == me.name:
            bot.quick_call_history[sent[2]] = sent[3]
        previous, since = bot.quick_candidate
        if sustained and previous != text:
            bot.quick_candidate = (text, now)
            return
        communication = 70
        if not ranked:
            try:
                from rlc_bot_style import _match as profile, _name
                entry = (profile[1].get(_name(me.name)) if profile else None) or {}
                communication = entry.get("communication", communication)
            except ImportError:
                pass
        min_duration = 0.10 if text.startswith("Passing") else 0.28
        if text and (not sustained or now - since >= min_duration * (1.7 - communication / 100)):
            if now - bot.quick_call_history.get(text, float("-inf")) >= 16 - communication / 12:
                _announce(match, me.name, text)

    side_x = -950 if position.x < 0 else 950
    responding = selection and (group == "1") == (selection[0] == "1")
    if group == "1" and selection and selection[1] in ("got", "go"):
        responding = True
    if group == "1" and responding and selection[1].startswith("kick"):
        responding = False  # Native kickoff roles, including custom Kickoff plans.
    if group == "0" and calls and not selection:
        # Keep the selected team style between short, situational instructions.
        now = time.monotonic()
        if _team_call:
            response = _team_response(bot,packet,me,bots,humans[0][1],match,ball,b.y < -4200 or bot.shot_coming(ball))
            if response is not None:
                bot.quick_candidate = ("", 0.0)
                return response
        if now >= bot.quick_sample_at:
            bot.quick_sample_at = now + .075
            danger = b.y < -4200 or bot.shot_coming(ball)
            say(_read_play(bot, packet, me, humans[0][1], nearest, danger), sustained=True)
    if group == "0" and not responding and (not ranked or me.name.casefold() in _party):
        style = _team_plan[1] if _team_plan and _team_plan[0] == match else _default_plan
        if style in _strategies:
            selection = ("2", style)
            responding = True
    # Tactical presets are party-only. A direct call is for every teammate.
    if responding and ranked and selection[1] in _strategies and me.name.casefold() not in _party:
        responding = False
    if not responding:
        now = time.monotonic()
        if not calls or now < bot.quick_sample_at:
            return False, None
        bot.quick_sample_at = now + 0.075
        if phase == MatchPhase.Kickoff:
            try:
                from rlc_bot_style import BotStyle
            except ImportError:
                return False, None
            plan = custom_kickoff(bot)
            role = getattr(bot, "kick_role", None)
            if plan and role is not None:
                if role == 0 or second_kickoff_taker(bot):
                    say("I got kickoff!")
                elif role == 1 and plan.get("second") == "up":
                    say("Following kickoff!")
            else:
                taker = BotStyle.kickoff_taker(packet, me.team)
                if taker == bot.index:
                    say("I got kickoff!")
                elif taker is not None and abs(BotStyle.support_spawn(packet, bot.index, taker)[1]) == 1280:
                    say("Following kickoff!")
        return False, None

    if len(selection) == 3:
        bot.quick_candidate = ("", 0.0)
    action = selection[1]
    incoming = phase == MatchPhase.Active and bot.shot_coming(ball)
    danger = phase == MatchPhase.Active and (b.y < -4200 or incoming)
    plan = _strategies.get(action)
    if plan and "lead" in plan:
        ordered = sorted(allies, key=lambda member: (_distance(member[1].physics.location, *look), member[0]))
        place = next(i for i, member in enumerate(ordered) if member[0] == bot.index)
        role = ("lead", "support", "cover")[min(place, 2)]
        action = plan.get(role, "native")
        if action == "native":
            return False, None
        if danger and action not in ("defend", "rotate"):
            return False, None
        if action == "position":
            target = plan.get(role + "X", 0), plan.get(role + "Y", -900)
            return True, bot.drive_to(me, target, look)
        if action == "starve":
            controls = _steal_boost(bot, packet, me, ball)
            if controls is not None:
                say("Stealing boost!")
                return True, controls
            return False, None
        if role != "lead" and action in ("attack", "center"):
            y = min(3900, max(-2400, b.y - (1350 if role == "cover" else 450)))
            lane = 0 if action == "center" else side_x
            return True, bot.drive_to(me, (lane, y), look)
    # Resolve a direct order once per command, even when two cars cross paths.
    # A demolished teammate or a new order immediately invalidates the assignment.
    direct = plan is None
    human = humans[0][1]
    command = (match, selection, tuple(i for i, _ in bots))
    if group == "1":
        if action not in ("got", "go", "hold", "follow", "boost"):
            # Native and editor kickoffs must retain their scripted contact and exit.
            if getattr(bot, "kick_role", None) == 0:
                say("I got kickoff!")
            return False, None
        order = getattr(bot, "rlc_kick_bot_order", ())
        taker = next((idx for idx in order if any(idx == i for i, _ in bots)), nearest)
        primary = bot.index == taker
        if action == "go" and primary:
            say("I got kickoff!")
            # The normal kickoff hook supplies the flip when it has acquired the call.
            if getattr(bot, "kick_role", None) == 0 and getattr(bot, "kick_call", None):
                return False, None
            return True, bot.drive_to(me, look, look, park=False)
        if action == "boost" and primary:
            # A requested pad run is independent of the keeper's automatic fuel threshold.
            pads = getattr(getattr(bot, "field_info", None), "boost_pads", ())
            available = [pad.location for pad, state in zip(pads or (), getattr(packet, "boost_pads", ()))
                         if pad.is_full_boost and state.is_active and pad.location.y < -3500
                         and pad.location.x * side_x > 0]
            if available:
                corner = min(available, key=lambda spot: _distance(position, spot.x, spot.y))
                pad = (corner.x, corner.y)
            else:
                pad = bot.boost_run(packet, me, side_x)
            if pad is not None:
                say("Getting boost!")
                return True, bot.drive_to(me, pad, look, park=False)
        if primary and action in ("follow", "got"):
            say("Following kickoff!")
            return True, bot.drive_to(me, (side_x * .32, -1650 if action == "follow" else -2250), look)
        if primary or action == "go":
            say("Staying back!")
        return True, bot.drive_to(me, (side_x * (.5 if primary else -.5), -4020 if primary else -3450), look)

    if danger and action not in ("defend", "rotate"):
        return False, None
    if action not in ("go", "attack", "got", "leave", "pass", "pass-mid", "center", "receive", "demo", "rotate", "defend"):
        return False, None

    def clamp(v, limit):
        return max(-limit, min(limit, v))

    # Read the moving ball before committing. Keep this compatible with a stationary kickoff.
    bv = getattr(ball, "velocity", None)
    lead_x = clamp(b.x + (bv.x * .34 if bv else 0), 3800)
    lead_y = clamp(b.y + (bv.y * .34 if bv else 0), 4800)
    receive_y = max(-2300, min(3980, lead_y + (780 if action == "receive" else 450)))
    if direct and getattr(bot, "rlc_order_key", None) != command:
        def cost(entry):
            idx, car = entry
            loc = car.physics.location
            if action in ("defend", "rotate"):
                return _distance(loc, 0, -3850), idx
            if action in ("center", "receive"):
                return _distance(loc, 0, receive_y), idx
            distance, facing, closing = _approach(car.physics, lead_x, lead_y)
            aerial = getattr(car, "air_state", AirState.OnGround) != AirState.OnGround
            return distance + 340*(1-facing) - .18*closing + 1600*aerial, idx
        bot.rlc_order_lead = min(bots, key=cost)[0]
        bot.rlc_order_key = command
        bot.rlc_order_done = False
        bot.rlc_order_touch = getattr(getattr(me, "latest_touch", None), "game_seconds", None)
    primary = not direct or bot.index == bot.rlc_order_lead

    def cover(deep=False):
        # Stay out of the dribbler's path. Third car protects the opposite side.
        lane = -1 if lead_x > 0 else 1
        if abs(lead_x) < 350:
            lane = -1 if side_x < 0 else 1
        y = max(-4020, min(1800, lead_y - (2300 if deep else 1250)))
        x = lane * (850 if deep else 1480)
        return True, bot.drive_to(me, (x, y), look)

    if action in ("defend", "rotate"):
        if not primary:
            return False, None
        if incoming:
            # Leave actual saves to the bot's aerial/goalkeeping policy.
            return False, None
        say("Defending!" if action == "defend" else "Rotating!")
        if action == "rotate" and position.y > -2900:
            return True, bot.drive_to(me, (-1550 if lead_x > 0 else 1550, -3350), look)
        return True, bot.drive_to(me, (clamp(lead_x * .24, 710), -3850), look)
    if action in ("got", "leave"):
        if primary:
            say("Leaving it!")
        if not primary:
            return True, bot.drive_to(me, (clamp(lead_x * .22, 800), max(-4070, min(0, lead_y-2550))), look)
        return cover(action == "leave")
    if action in ("center", "receive"):
        if not primary:
            return cover(True)
        say("In the middle!")
        return True, bot.drive_to(me, (clamp(lead_x * -.14, 540) if action == "receive" else 0, receive_y), look)
    if action == "demo":
        opponents = [p for p in packet.players if p.team != bot.team and p.demolished_timeout <= 0]
        assignment = _bump_assignment(bots if direct else [(bot.index, me)], opponents)
        if assignment is None:
            return False, None
        if assignment[1] != bot.index:
            return cover(True)
        target = assignment[2]
        distance, alignment, _ = _approach(me.physics, *target)
        controls = bot.drive_to(me, target, target, park=False)
        if alignment > .7:
            controls.boost = distance > 240
            say("Bumping!")
        return True, controls
    if not primary:
        return cover(True)
    if direct:
        touch = getattr(getattr(me, "latest_touch", None), "game_seconds", None)
        if touch is not None and touch != bot.rlc_order_touch:
            bot.rlc_order_done = True
        if bot.rlc_order_done:
            return True, None
    if b.z > 320:
        return True, None
    distance, alignment, closing = _approach(me.physics, *look)
    eta = min(.7, distance / max(1350, closing))
    x = clamp(b.x + (bv.x * eta if bv else 0), 3860)
    y = clamp(b.y + (bv.y * eta if bv else 0), 4950)
    passing = action in ("pass", "pass-mid")
    if passing:
        if b.z > 165:
            return True, None
        hx, hy = _project(human.physics, min(1.0, eta + .35))
        target = (0 if action == "pass-mid" else clamp(hx, 3550),
                  clamp(max(hy, y + 500) if action == "pass-mid" else hy, 4420))
        if math.hypot(target[0]-x, target[1]-y) < 420 or target[1] < y - 300:
            return False, None
    else:
        target = (0, 5120)
        if distance < 570:
            return True, None
    dx, dy = target[0]-x, target[1]-y
    length = max(1, math.hypot(dx, dy))
    # Approach from behind the intended contact, then drive through the ball.
    offset = min(355, max(0, (distance-220)*.46))
    spot = (clamp(x-offset*dx/length, 3900), clamp(y-offset*dy/length, 4960))
    if distance < 250 and passing:
        spot = (x + 115*dx/length, y + 115*dy/length)
    if alignment > .35 or distance < 1000:
        say(("Passing mid!" if action == "pass-mid" else "Passing!") if passing else "I got it!")
    # drive_to normally steers around the look target. A contact needs a straight run.
    controls = bot.drive_to(me, spot, spot, park=False)
    if distance > 1750 and alignment > .91 and getattr(me, "boost", 0) > 24:
        controls.boost = True
    return True, controls
