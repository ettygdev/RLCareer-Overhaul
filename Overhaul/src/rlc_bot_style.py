"""Small, opt-in adjustments to native career bots, after their tactics."""
import json
import math
import os
from pathlib import Path
import time
import unicodedata

from career_tactics import KickoffWindow
from rlbot.flat import AirState, ControllerState, MatchPhase
from rlc_advanced_moves import AdvancedMoves, add, aerial_pass_plan, air_controls, ball_forecast, ball_path, basis, clip, dot, flip_available, goal_lane, native_ball_position, predicted_touch, scale, shot_normal, sub, touch_id, unit, vector

_PROFILES = {
    # Confirmed public name only. Tunable interpretations, not learned profiles.
    "zen": (320, 32, 7, 3, 1150),
    "atow": (355, 34, 8, 3, 1075),
    "stizzy": (370, 38, 9, 3, 1000),
    "vatira": (370, 36, 8, 3, 1040),
}
_token = os.environ.get("RLC_INVENTORY_LAUNCH_TOKEN")
_tactics = os.environ.get("RLCAREER_TACTICS")
_directory = Path(_tactics).parent if _tactics and _token and os.environ.get("RLC_DISABLE_BOT_STYLE") != "1" else None
_profile_stamp = None
_profile_expiry = 0
_next_profile_check = 0
_match = None


def _name(value):
    return "".join(char for char in unicodedata.normalize("NFKD", value.casefold())
                   if char.isalnum())


def _profiles():
    global _next_profile_check
    now = time.monotonic()
    if now >= _next_profile_check:
        _next_profile_check = now + .25
        _reload_profiles()
    return _match


def _reload_profiles():
    global _profile_stamp, _profile_expiry, _match
    if _directory is None:
        return
    try:
        profile_path = _directory / "rlc-bot-styles.json"
        camera_path = _directory / "inventory-cameras.tsv"
        stamp = (camera_path.stat().st_mtime_ns,
                 profile_path.stat().st_mtime_ns if profile_path.is_file() else None)
        now = time.time() * 1000
        if stamp == _profile_stamp and _profile_expiry > now:
            return
        header = camera_path.read_text(encoding="utf-8").splitlines()[0].split()
        if len(header) == 8 and header[7] == "ranked":
            _match, _profile_stamp, _profile_expiry = (header[0], {}), stamp, int(header[1])
            return
        profile = json.loads(profile_path.read_text(encoding="utf-8"))
        camera = header[0]
        token = profile["token"]
        if token.startswith(_token + "-") and (camera == token or camera.startswith(token + ".")) and profile["expires"] > now:
            entries = {}
            for player in profile["players"]:
                key = _name(player["name"])
                # Canonicalization collisions must never assign the wrong profile.
                entries[key] = None if key in entries else player
            _match = profile["token"], entries
            _profile_stamp, _profile_expiry = stamp, profile["expires"]
        else:
            _match, _profile_stamp, _profile_expiry = None, stamp, now + 250
    except (OSError, ValueError, KeyError, IndexError, TypeError):
        _match, _profile_stamp, _profile_expiry = None, None, 0


def _quick_chat_active():
    try:
        from rlc_quick_chat import _refresh
        cfg = _refresh()
        return bool(cfg and cfg[1])
    except ImportError:
        return False


def _controls(wanted, **changes):
    fields = ("throttle", "steer", "pitch", "yaw", "roll", "jump", "boost", "handbrake", "use_item")
    return ControllerState(**{key: changes.get(key, getattr(wanted, key)) for key in fields})


def _horizontal(a, x, y):
    return math.hypot(a.x - x, a.y - y)


def execution_precision(commands, mechanics, control, sense, tick):
    # Keep button timing and neutral dodge/release axes exact. Analog error
    # changes gradually, so a rating cannot cause per-packet input jitter.
    adjusted = commands.copy()
    ratings = {"pitch": mechanics, "yaw": mechanics, "roll": mechanics,
               "throttle": control, "steer": (mechanics + sense) * .5}
    for axis, rating in ratings.items():
        value = commands.get(axis, 0)
        if not value:
            continue
        error = (1 - max(0, min(100, rating)) / 100) ** 1.4
        # Preserve authority on small feedback corrections, which otherwise
        # get attenuated every frame and leave a residual tracking error.
        factor = 1 - error * (.035 + .045 * abs(value))
        adjusted[axis] = clip(value * factor)
    # Keep direction errors from turning an intended dodge into a neutral jump.
    if commands.get("jump"):
        requested = math.hypot(commands.get("pitch", 0), commands.get("yaw", 0))
        actual = math.hypot(adjusted.get("pitch", 0), adjusted.get("yaw", 0))
        if requested >= .60 and actual < .60:
            for axis in ("pitch", "yaw"):
                if axis in adjusted:
                    adjusted[axis] *= .60 / actual
    return adjusted


class BotStyle:
    def __init__(self):
        self.identity = None
        self.kickoff = KickoffWindow()
        self.idle_since = None
        self.lock_since = None
        self.unlock_until = 0
        self.empty_since = None
        self.refill_target = None
        self.refill_skip = None
        self.goal_idle_since = None
        self.goal_exit_until = -1
        self.takeoff = None
        self.dash_release_since = None
        self.next_wave_dash = 0
        self.pass_play = None
        self.pass_started = 0
        self.pass_ground_start = False
        self.next_pass = 0
        self.prejump_until = 0
        self.prejump_target = None
        self.next_aerial = 0
        self.last_tick = -1
        self.advanced = AdvancedMoves()

    def apply(self, packet, index, wanted, field_info=None):
        current = _profiles()
        if current is None or not 0 <= index < len(packet.players):
            return wanted
        player = packet.players[index]
        entry = current[1].get(_name(player.name))
        if not player.is_bot:
            return wanted
        tick = packet.match_info.frame_num
        identity = (current[0], player.player_id)
        if self.identity != identity or tick < self.last_tick:
            self.__init__()
            self.identity = identity
        self.last_tick = tick
        if self.kickoff.update(packet):
            self.lock_since = self.empty_since = self.refill_target = self.refill_skip = None
            self.unlock_until = 0
            return wanted
        if packet.match_info.match_phase != MatchPhase.Active or not packet.balls or player.demolished_timeout > 0 or _quick_chat_active():
            self.takeoff = None
            self.pass_play = None
            self.prejump_target = None
            self.dash_release_since = None
            if self.advanced.move:
                self.advanced.cancel(tick)
            return wanted
        ball = packet.balls[0].physics
        if (math.hypot(ball.location.x, ball.location.y) < 60
                and getattr(packet.match_info, "game_time_remaining", 1) > 0):
            self.takeoff = None
            self.pass_play = None
            self.prejump_target = None
            self.dash_release_since = None
            if self.advanced.move:
                self.advanced.cancel(tick)
            return wanted

        grounded = player.air_state == AirState.OnGround
        me = player.physics.location
        # Do not replace an active native save, reception or final approach
        # with a rotation, pad detour or a new mechanical sequence.
        danger = self.goal_threat(player, ball)
        decision = None
        if not danger:
            if grounded and me.z < 65:
                # A predicted collision with the human takes precedence even
                # when our arrival estimate favours the bot.
                decision = self.teammate_spacing(packet, index, ball, human_only=True)
                if decision is None:
                    decision = self.yield_committed_touch(packet, index, ball, wanted, early=True)
            if decision is None:
                decision = self.zero_second_touch(packet, index, ball, wanted)
        if danger or decision is not None or self.native_priority(packet, index, ball, wanted):
            self.pass_play = self.takeoff = self.prejump_target = None
            self.empty_since = self.refill_target = self.idle_since = None
            self.goal_exit_until = -1
            if self.advanced.move:
                self.advanced.cancel(tick)
            return wanted if decision is None else _controls(wanted, **decision)
        if self.break_rule_one(packet, player, wanted, tick):
            self.pass_play = self.takeoff = self.prejump_target = None
            if self.advanced.move:
                self.advanced.cancel(tick)
            return _controls(wanted, throttle=-.9, steer=.85, boost=False, jump=False, handbrake=False)
        # Resolve the race before any rule can send the first car away.
        first = False
        if grounded and me.z < 65:
            x, y, z = ball_path(ball, .20)
            gap = _horizontal(me, x, y)
            first = (z < 300 and gap < 2250 and
                     self.first_to_ball(packet, player.team, x, y) == index)
            if first:
                self.empty_since = self.refill_target = None
                # Challenge a low ball from goal side. Keep the learned policy
                # for flips, dribbles, wall play and awkward approach angles.
                forward = (y-me.y) * (1 if player.team == 0 else -1)
                if (not wanted.jump and self.advanced.move is None and self.takeoff is None and
                        165 < gap < 1580 and forward > .30 * gap and z < 165
                        and abs(x) < 3650 and abs(y) < 4750 and not wanted.handbrake
                        and _horizontal(me,ball.location.x,ball.location.y) > 150
                        and any(o.team != player.team and o.demolished_timeout <= 0
                                and o.physics.location.z < 270 and
                                _horizontal(o.physics.location,x,y) < 1050 for o in packet.players)):
                    target = unit((x-me.x, y-me.y, 0))
                    front, _, _ = basis(player.physics.rotation)
                    if dot(front,target) > .76:
                        aim = self.contact_aim(player,ball,x,y,target,gap,challenge=True)
                        if aim is not None:
                            return _controls(wanted, **aim)

        if not first and grounded and me.z < 65 and not wanted.jump:
            defense = self.leave_boost_for_defense(packet, player, ball, field_info, wanted)
            if defense is not None:
                self.pass_play = None
                self.takeoff = None
                if self.advanced.move:
                    self.advanced.cancel(tick)
                return _controls(wanted, **defense)
        if not first and grounded and me.z < 65 and not wanted.jump:
            separation = self.teammate_spacing(packet, index, ball)
            if separation is not None:
                return _controls(wanted, **separation)
            cover = self.rotation_cover(packet, index, ball, wanted) if ball.location.z < 300 else None
            if cover is None:
                cover = self.yield_committed_touch(packet, index, ball, wanted)
            if cover is not None:
                self.pass_play = None
                if self.advanced.move:
                    self.advanced.cancel(tick)
                return _controls(wanted, **cover)
        if not first and grounded and me.z < 65 and field_info is not None:
            yielding = self.boost_pickup(packet, player, ball, wanted, field_info, yield_only=True)
            if yielding is not None:
                return _controls(wanted, **yielding)

        if not first and grounded and me.z < 65 and not wanted.jump and self.advanced.move is None and field_info is not None:
            refill = self.refill_empty_boost(packet, player, ball, field_info, tick)
            if refill is not None:
                return _controls(wanted, **refill)

        # A neutral controller for a sustained period can strand a car away from play.
        idle = grounded and not (wanted.throttle or wanted.steer or wanted.jump or wanted.boost)
        idle = idle and math.hypot(player.physics.velocity.x, player.physics.velocity.y) < 100
        self.idle_since = (tick if self.idle_since is None else self.idle_since) if idle else None
        if self.idle_since is not None and tick - self.idle_since >= 96:
            attack = 1 if player.team == 0 else -1
            if abs(me.y) < 4700 and _horizontal(me, ball.location.x, ball.location.y) > 250:
                covering = any(ally is not player and ally.team == player.team and ally.demolished_timeout <= 0
                               and _horizontal(ally.physics.location, ball.location.x, ball.location.y)
                               < _horizontal(me, ball.location.x, ball.location.y)
                               for ally in packet.players)
                y = ball.location.y - attack * (1150 if covering else 140)
                if _horizontal(me, ball.location.x, y) > 350:
                    return _controls(wanted, **self.ground_aim(player, ball.location.x, y, .65, False, allow_turn=True))

        if grounded and me.z < 65 and not wanted.jump and self.advanced.move is None:
            simple = self.close_play(packet, index, ball, wanted, simple_only=True)
            if simple is not None:
                return _controls(wanted, **simple)
        if self.takeoff is None and self.prejump_target is None and self.advanced.move is None:
            pass_controls = self.aerial_pass_controls(packet, index, ball, tick, allow_redirect=bool(entry))
            if pass_controls is not None:
                attributes = entry or {}
                passing = attributes.get("passing", 70)
                control = attributes.get("ballControl", attributes.get("mechanics", 70))
                return _controls(wanted, **execution_precision(pass_controls, passing, control, passing, tick))
        if not entry:
            cover = self.rotation_cover(packet, index, ball, wanted) if not first and grounded and not wanted.jump else None
            return _controls(wanted, **cover) if cover is not None else wanted

        mechanics = max(0, min(100, float(entry["mechanics"])))
        control = float(entry.get("ballControl", mechanics))
        sense = float(entry.get("gameSense", mechanics))
        attack_skill = entry.get("attack", 70)
        defense = entry.get("defense", 70)
        passing = entry.get("passing", 70)
        self.advanced.passing = passing
        self.advanced.bumps = entry.get("bumps", 70)
        self.advanced.defense = defense
        self.advanced.mechanics = mechanics
        pro = _PROFILES.get(_name(player.name)) if entry["isPublic"] else None
        height, boost, hold, release, reach = pro or (415, 39, 9, 4, 900)
        if (grounded and me.z < 65 and not wanted.jump and self.advanced.move is None
                and _horizontal(me, ball.location.x, ball.location.y) > 350):
            for enemy in packet.players:
                if enemy.team == player.team or enemy.demolished_timeout > 0:
                    continue
                gap = sub(vector(me), vector(enemy.physics.location))
                relative = sub(vector(enemy.physics.velocity), vector(player.physics.velocity))
                closing = dot(relative, unit(gap))
                if not (closing > 1350 and 165 < math.hypot(*gap) < 800 and abs(gap[2]) < 105):
                    continue
                eta = dot(gap, relative) / max(1, dot(relative, relative))
                miss = sub(gap, scale(relative, eta))
                if .10 < eta < .22 + defense * .001 and math.hypot(*miss) < 102:
                    return _controls(wanted, jump=True, boost=False, pitch=0, yaw=0, roll=0)
        if (grounded and me.z < 65 and wanted.throttle > .5 and not wanted.jump
                and _horizontal(me, ball.location.x, ball.location.y) > 700):
            velocity = vector(player.physics.velocity)
            if math.hypot(velocity[0], velocity[1]) > 1950:
                for enemy in packet.players:
                    if enemy.team == player.team or enemy.demolished_timeout > 0:
                        continue
                    gap = sub(vector(enemy.physics.location), vector(me))
                    relative = sub(velocity, vector(enemy.physics.velocity))
                    if not (105 < math.hypot(*gap) < 850 and abs(gap[2]) < 85
                            and dot(velocity, unit(gap)) > 1500):
                        continue
                    eta = dot(gap, relative) / max(1, dot(relative, relative))
                    if .10 < eta < .38 and math.hypot(*sub(gap, scale(relative, eta))) < 120:
                        _, left, _ = basis(player.physics.rotation)
                        side = -1 if dot(gap, left) >= 0 else 1
                        return _controls(wanted, boost=False, throttle=-.35, steer=.55 * side)
        if grounded:
            escape = self.leave_idle_goal(player, ball, wanted, tick)
            if escape is not None:
                return _controls(wanted, **escape)
        else:
            self.goal_idle_since = None
        attack = 1 if player.team == 0 else -1
        bounce_setup = (self.advanced.stage in ("bounce-wait", "bounce-rise") or
                        (grounded and 105 < ball.location.z < 270 and abs(ball.velocity.z) > 170
                         and -1350 < attack * ball.location.y < 3550 and player.boost >= 25
                         and 95 < _horizontal(me, ball.location.x, ball.location.y) < 410
                         and all(other.team == player.team or other.demolished_timeout > 0
                                 or _horizontal(other.physics.location, ball.location.x, ball.location.y) > 780
                                 for other in packet.players)))
        if grounded and me.z < 65 and hasattr(ball, "velocity") and not bounce_setup:
            rotation = None if first else self.rotation_cover(packet, index, ball, wanted)
            if rotation is not None:
                if self.advanced.move:
                    self.advanced.cancel(tick, retry=35)
                self.takeoff = None
                return _controls(wanted, **execution_precision(rotation, mechanics, control, sense, tick))
            correction = self.close_play(packet, index, ball, wanted, attack_skill, defense)
            if correction is not None:
                self.takeoff = None
                if self.advanced.move:
                    self.advanced.cancel(tick)
                return _controls(wanted, **execution_precision(correction, mechanics, control, defense if attack * ball.location.y < 0 else attack_skill, tick))
        if grounded and me.z < 55 and self.advanced.move is None and field_info is not None:
            pickup = None if first else self.boost_pickup(packet, player, ball, wanted, field_info)
            if pickup is not None:
                return _controls(wanted, **pickup)
        if not first and grounded and wanted.throttle >= 0:
            cover = self.cover_aerial(packet, index, ball)
            if cover is not None:
                return _controls(wanted, **cover)
        setup = (wanted.throttle > .7
                 and not wanted.handbrake and abs(wanted.steer) < .2
                 and 380 < _horizontal(me, ball.location.x, ball.location.y) < 850
                 and all(_horizontal(other.physics.location, ball.location.x, ball.location.y) > 1150
                         for other in packet.players if player.team != other.team and other.demolished_timeout <= 0))
        if setup:
            height, reach = min(290, height), max(1050, reach)

        if (not grounded and self.advanced.stage != "ceiling-reset"
                and (surface := self.surface_recovery(player, ball)) is not None):
            self.takeoff = None
            self.prejump_target = None
            keep_move = surface.pop("keep_move", False)
            if self.advanced.move and not keep_move:
                self.advanced.trace(player, self.advanced.move, "surface-recovery", tick)
                self.advanced.cancel(tick, retry=0)
            return _controls(wanted, **execution_precision(surface, mechanics, control, sense, tick))

        if self.takeoff is not None:
            elapsed = tick - self.takeoff
            if player.boost < 8 or elapsed >= hold + release + 3 or (grounded and elapsed >= hold):
                self.takeoff = None
            elif elapsed < hold:
                return _controls(wanted, jump=True, boost=True,
                                 **execution_precision({'pitch': max(wanted.pitch, .55)}, mechanics, control, sense, tick))
            elif elapsed < hold + release:
                return _controls(wanted, jump=False, boost=True, pitch=0, yaw=0, roll=0)
            elif player.dodge_timeout > 0:
                return _controls(wanted, jump=True, boost=True, pitch=0, yaw=0, roll=0)
            else:
                self.takeoff = None
                return wanted

        if not grounded and self.advanced.move is None and self.prejump_target is None:
            dash = self.recovery_wave_dash(player, ball, wanted, tick)
            if dash is not None:
                return _controls(wanted, **execution_precision(dash, mechanics, control, sense, tick))
        else:
            self.dash_release_since = None

        if not grounded and (not wanted.jump or self.advanced.move is None):
            committed = self.advanced.move is not None
            recovery = self.recover(player, ball, urgent=committed or wanted.boost or wanted.jump)
            if recovery is not None:
                if committed:
                    self.advanced.cancel(tick)
                self.prejump_target = None
                return _controls(wanted, **execution_precision(recovery, mechanics, control, sense, tick))
        if self.prejump_target is not None:
            if grounded or tick >= self.prejump_until:
                self.prejump_target = None
            else:
                target = ball_path(ball, .18) if ball.location.z > 285 else self.prejump_target
                direction = sub(target, vector(me))
                front, _, _ = basis(player.physics.rotation)
                return _controls(wanted, **execution_precision(
                    dict(air_controls(player, direction, (0, 0, 1)), jump=False,
                         boost=dot(front, unit(direction)) > .78), mechanics, control, sense, tick))

        if os.environ.get("RLC_DISABLE_ADVANCED_MOVES") != "1" and hasattr(player, "latest_touch"):
            changes = self.advanced.update(packet, index, wanted)
            if changes is not None:
                action_skill = sense
                if self.advanced.stage in ("pass", "ground-pass"):
                    action_skill = passing
                elif self.advanced.stage == "bump":
                    action_skill = self.advanced.bumps
                elif self.advanced.move == "squishy-save":
                    action_skill = defense
                aim_skill = mechanics if action_skill == sense else (mechanics + action_skill) / 2
                return _controls(wanted, **execution_precision(changes, aim_skill, control, action_skill, tick))

        forecast = None
        if (grounded and me.z < 65 and tick >= self.next_aerial and player.boost >= 34
                and not wanted.handbrake and hasattr(player, "latest_touch") and self.advanced.move is None):
            forecast = self.prejump_clear(packet, index, ball)
            if forecast is None:
                forecast = self.prejump_contact(packet, index, ball)
        deliberate = setup or wanted.jump or (wanted.throttle > .65
                                      and abs(wanted.steer) <= .22 and not wanted.handbrake
                                      and math.hypot(player.physics.velocity.x, player.physics.velocity.y) >= 550)
        if forecast is not None or (grounded and me.z < 65 and deliberate and (wanted.boost or setup) and wanted.pitch >= 0
                and player.boost >= boost and tick >= self.next_aerial
                and self.has_aerial(packet, index, player, ball, height, reach)):
            self.takeoff = tick
            self.next_aerial = tick + 240
            if forecast is not None:
                self.prejump_target, self.prejump_until = forecast, tick + 86
            if os.environ.get("RLC_BOT_STYLE_TRACE") == "1":
                print(f"[career-style] {player.name}: fast aerial at frame {tick}", flush=True)
            return _controls(wanted, jump=True, boost=True,
                                 **execution_precision({'pitch': max(wanted.pitch, .55)}, mechanics, control, sense, tick))

        if (grounded and first and player.boost >= 38
                and wanted.throttle > .9 and abs(wanted.steer) < .10 and not wanted.jump
                and not wanted.handbrake and abs(me.x) < 3100 and abs(me.y) < 3900):
            velocity = player.physics.velocity
            distance = _horizontal(me, ball.location.x, ball.location.y)
            if 1400 < distance < 2700 + (attack_skill - 70) * 6 and 750 < math.hypot(velocity.x, velocity.y) < 1790:
                goalward = (ball.location.x - me.x, ball.location.y - me.y, 0)
                front, _, _ = basis(player.physics.rotation)
                if dot(front, unit(goalward)) > .98:
                    return _controls(wanted, boost=True)

        return wanted

    @staticmethod
    def goal_threat(car, ball):
        attack = 1 if car.team == 0 else -1
        b = ball.location
        # Use the Hub trajectory when available, including bounces.
        if attack * ball.velocity.y < 0:
            eta = (-attack * 5120 - b.y) / ball.velocity.y
            if 0 < eta < 2:
                x, y, z = ball_path(ball, eta)
                if abs(x) < 980 and z < 740 and attack*y < -4700:
                    return True

        return False

    def native_priority(self, packet, index, ball, wanted):
        car = packet.players[index]
        pos, vel = car.physics.location, car.physics.velocity
        attack = 1 if car.team == 0 else -1
        b = ball.location
        if (car.air_state == AirState.OnGround and attack * pos.y < 0
                and (wanted.throttle or wanted.boost or wanted.jump or wanted.steer
                     or attack*b.y < -2150)):
            covered = any(i != index and mate.team == car.team and mate.demolished_timeout <= 0
                          and mate.air_state == AirState.OnGround
                          and attack * (mate.physics.location.y-pos.y) < 0
                          and abs(mate.physics.location.x) < 2300
                          for i, mate in enumerate(packet.players))
            if not covered and (attack*b.y < 0 or attack*ball.velocity.y < 0):
                return True

        if self.takeoff is not None or self.prejump_target is not None or self.advanced.move:
            return False
        if wanted.jump:
            return True
        offset = sub(vector(b), vector(pos))
        relative = sub(vector(vel), vector(ball.velocity))
        closing = dot(relative, unit(offset))
        if car.air_state == AirState.InAir:
            # Keep native flight inputs through the approach, including a
            # deliberate boost release. Leave distant recoveries available.
            return closing > 0 and (wanted.boost or math.hypot(*offset) < 850) and (
                wanted.pitch or wanted.yaw or wanted.roll or wanted.boost)
        if pos.z > 65 or b.z > 260:
            return False
        distance = math.hypot(*offset)
        if distance < 240:
            # Leave a controlled pop or a flick available to the mechanics module.
            return b.z < 125 or closing > 350
        if closing <= 0 or wanted.throttle <= 0:
            return False
        # Preserve a collision course instead of steering at a second aim point.
        eta = dot(offset, relative) / max(1, dot(relative, relative))
        if not 0 < eta < .55:
            return False
        miss = sub(sub(ball_path(ball, eta), vector(pos)), scale(vector(vel), eta))
        if math.hypot(*miss) >= 138:
            return False
        # A glancing hit on an open net can still miss wide. Allow shot
        # alignment when the estimated contact normal points outside the posts.
        if attack*b.y > 2350 and attack*offset[1] > 0:
            end_x = b.x + offset[0] * (attack*5120-b.y) / offset[1]
            if abs(end_x) > 800:
                return False
        return self.first_to_ball(packet, car.team, *ball_path(ball, .20)[:2]) == index

    @staticmethod
    def kickoff_taker(packet, team):
        # +Y attackers have field +X on their left; mirror for -Y.
        attack = 1 if team == 0 else -1
        candidates = [(math.hypot(pos.x, pos.y), -attack * pos.x, index)
                      for index, car in enumerate(packet.players)
                      for pos in (car.physics.location,)
                      if car.team == team and car.demolished_timeout <= 0 and attack * pos.y < -1000]
        if not candidates:
            return None
        nearest = min(distance for distance, _, _ in candidates)
        return min((side, index) for distance, side, index in candidates if distance <= nearest + 40)[1]

    @staticmethod
    def support_spawn(packet, index, taker):
        car = packet.players[index]
        attack = 1 if car.team == 0 else -1
        spawn = car.physics.location
        support = [i for i, other in enumerate(packet.players)
                   if i != taker and other.team == car.team and other.demolished_timeout <= 0]
        follow = min(support, key=lambda i: (math.hypot(packet.players[i].physics.location.x,
                                                        packet.players[i].physics.location.y), i))
        side = 1 if spawn.x >= 0 else -1
        if follow == index:
            return (side * 420, -attack * 1280)
        # Stay deep and move toward a lateral boost lane.
        return (side * 1540, -attack * 3000)

    @staticmethod
    def drive_kickoff_support(player, wanted, target):
        pos = player.physics.location
        dx, dy = target[0] - pos.x, target[1] - pos.y
        angle = math.atan2(dy, dx) - player.physics.rotation.yaw
        angle = math.atan2(math.sin(angle), math.cos(angle))
        distance = math.hypot(dx, dy)
        velocity = player.physics.velocity
        speed = math.hypot(velocity.x, velocity.y)
        throttle = (-.7 if speed > 450 else 0) if distance < 180 + speed * .22 else (.65 if abs(angle) < .8 else .40)
        return _controls(wanted, throttle=throttle, steer=max(-1, min(1, 2.3 * angle)), jump=False,
                         boost=False, pitch=0, yaw=0, roll=0, handbrake=abs(angle) > 1.05 and speed > 450)

    def aerial_pass_controls(self, packet, index, ball, tick, allow_redirect=True):
        car = packet.players[index]
        if tick < self.next_pass:
            return None
        if self.pass_play is None:
            play = aerial_pass_plan(packet, ball, car.team)
            if play is None or index not in (play.passer, play.receiver):
                return None
            self.pass_play, self.pass_started = play, tick
            self.pass_ground_start = car.air_state == AirState.OnGround
        play = self.pass_play
        if max(play.passer, play.receiver) >= len(packet.players):
            self.pass_play = None
            return None
        passer = packet.players[play.passer]
        receiver = packet.players[play.receiver]
        elapsed = tick - self.pass_started
        launched = touch_id(passer) > play.touch
        intercepted = any(touch_id(other) > touch_id(passer) for i, other in enumerate(packet.players)
                          if i != play.passer and hasattr(other, "latest_touch"))
        position = vector(car.physics.location)
        toward = sub(play.target, vector(ball.location))
        in_flight = dot(vector(ball.velocity), unit(toward)) > 355
        if (elapsed > (164 if launched else 62) or intercepted or passer.demolished_timeout > 0
                or receiver.demolished_timeout > 0 or (launched and index == play.passer)
                or (launched and not in_flight and math.hypot(*toward) > 550)):
            self.pass_play = None
            self.next_pass = tick + 125
            return None
        front, _, _ = basis(car.physics.rotation)
        if index == play.passer:
            attack = 1 if car.team == 0 else -1
            origin = ball_path(ball, .10)
            lane = unit(sub(play.target, origin))
            # Bias the approach below the ball and behind the desired pass.
            impulse = shot_normal(lane, vector(ball.velocity), speed=1410)
            aim = sub(origin, scale(impulse, 84))
            gap = sub(vector(ball.location), position)
            if car.air_state == AirState.OnGround:
                if (math.hypot(gap[0], gap[1]) < 160 and gap[2] < 220 and dot(front, unit(gap)) > .73
                        and attack * gap[1] > 50):
                    return dict(jump=True, throttle=1, pitch=.20, boost=False)
                return self.ground_aim(car, aim[0], aim[1], .88, False)
            direction = sub(aim, position)
            return dict(air_controls(car, direction, (0, 0, 1)), jump=False, throttle=.8,
                        boost=math.hypot(*gap) > 192 and dot(front, unit(direction)) > .88)

        if launched and car.air_state == AirState.InAir:
            actual = ball_path(ball, .14)
            gap = sub(actual, position)
            if math.hypot(*gap) < 510:
                attack = 1 if car.team == 0 else -1
                rivals = [enemy for enemy in packet.players
                          if enemy.team != car.team and enemy.demolished_timeout <= 0]
                lane, clearance = goal_lane(actual, vector(ball.velocity), attack, rivals)
                if (allow_redirect and attack * actual[1] > 2350 and clearance > 480 and dot(unit(gap), lane) > .63
                        and dot(front, unit(gap)) > .57 and 170 < math.hypot(*gap) < 430):
                    self.advanced.begin("pass-redirect", "pass-redirect", car, tick)
                # The normal mechanics controller owns the final touch in reach.
                if self.advanced.move or math.hypot(*gap) < 280:
                    self.pass_play = None
                    self.next_pass = tick + 130
                    return None
        if elapsed < 8 and self.pass_ground_start:
            return dict(jump=True, pitch=.55, boost=car.boost > 28, throttle=1)
        if (self.pass_ground_start and play.target[2] > 440 and 12 <= elapsed < 16
                and flip_available(car) and car.has_jumped):
            return dict(jump=True, pitch=0, yaw=0, roll=0, boost=True, throttle=1)
        target = ball_path(ball, .23) if launched else play.target
        direction = sub(target, position)
        # Wait in the lane until the pass is hit, then reacquire its real path.
        return dict(air_controls(car, direction, (0, 0, 1)), jump=False, throttle=.7,
                    boost=math.hypot(*direction) > 245 and dot(front, unit(direction)) > .86)

    @staticmethod
    def zero_second_touch(packet, index, ball, wanted):
        info = packet.match_info
        if getattr(info, "game_time_remaining", 1) > 0 or getattr(info, "is_overtime", False):
            return None
        car = packet.players[index]
        scores = {team.team_index: team.score for team in getattr(packet, "teams", ())}
        if car.team not in scores or 1 - car.team not in scores:
            return None
        attack = 1 if car.team == 0 else -1
        lead = scores[car.team] - scores[1-car.team]
        bx, by, bz = ball_path(ball, .16)
        # RLBot packet access can return distinct wrappers for the same player.
        allies = ((i, ally) for i, ally in enumerate(packet.players)
                  if ally.team == car.team and ally.demolished_timeout <= 0)
        closest = min(allies, key=lambda item: math.dist(vector(item[1].physics.location), (bx, by, bz)))
        if closest[0] != index:
            return None
        pressure = any(enemy.team != car.team and enemy.demolished_timeout <= 0
                       and _horizontal(enemy.physics.location, bx, by) < 680 for enemy in packet.players)
        drop = lead > 0 or (lead == 0 and attack * by < -650 and pressure)
        lift = lead == -1 or (lead == 0 and attack * by > 450)
        pos = car.physics.location
        distance = _horizontal(pos, bx, by)
        if not (drop or lift) or distance > 950:
            return None
        if car.air_state != AirState.OnGround:
            if abs(pos.z - bz) > 300:
                return None
            target = (bx, by, bz + (74 if drop else -50))
            direction = sub(target, vector(pos))
            front, _, _ = basis(car.physics.rotation)
            return dict(air_controls(car, direction, (0, 0, 1)), jump=False,
                        boost=dot(front, unit(direction)) > .90)
        if drop and attack * (by - pos.y) < 25:
            # Stay goal-side. A touch back towards our own goal is worse than a bounce.
            return None
        if bz > (235 if drop else 300) or (drop and ball.velocity.z < -170 and not pressure):
            return None
        aim = BotStyle.ground_aim(car, bx, by, .90, lift and distance > 370)
        if lift and wanted.jump:
            return {"jump": True}
        if aim is not None and lift and distance < 245 and bz > 115 and abs(aim["steer"]) < .42:
            aim.update(jump=True, pitch=0, yaw=0, roll=0)
        return aim

    def break_rule_one(self, packet, player, wanted, tick):
        pos, vel = player.physics.location, player.physics.velocity
        if player.air_state != AirState.OnGround or wanted.jump or math.hypot(vel.x, vel.y) > 160:
            self.lock_since = None
            return False
        if tick < self.unlock_until:
            return True
        yaw = player.physics.rotation.yaw
        forward = (math.cos(yaw), math.sin(yaw), 0)
        for car in packet.players:
            other, speed = car.physics.location, car.physics.velocity
            gap = (other.x - pos.x, other.y - pos.y, 0)
            distance = math.hypot(*gap)
            if (car is player or car.demolished_timeout > 0 or car.air_state != AirState.OnGround
                    or not 85 < distance < 170 or abs(other.z - pos.z) > 32
                    or math.hypot(speed.x, speed.y) > 160 or dot(gap, forward) < .88 * distance
                    or math.cos(car.physics.rotation.yaw - yaw) > -.85):
                continue
            if self.lock_since is None:
                self.lock_since = tick
            if tick - self.lock_since >= 48:
                self.unlock_until = tick + 32
                self.lock_since = None
                return True
            return False
        self.lock_since = None
        return False

    def refill_empty_boost(self, packet, player, ball, field_info, tick):
        if player.boost > 3:
            self.empty_since = self.refill_target = None
            return None
        if self.empty_since is None:
            self.empty_since = tick
        if tick - self.empty_since < 65:
            return None
        attack = 1 if player.team == 0 else -1
        pos = player.physics.location
        bx, by, _ = ball_path(ball, .40)
        if attack * by < -2150 or _horizontal(pos,bx,by) < 1200:
            self.refill_target = None
            return None
        pads, states = field_info.boost_pads, packet.boost_pads
        if len(pads) != len(states):
            return None
        if self.refill_target is not None:
            index, deadline, initial = self.refill_target
            p = pads[index].location
            if states[index].is_active and tick < deadline and _horizontal(pos,p.x,p.y) < initial + 420:
                return self.ground_aim(player,p.x,p.y,.85,False,allow_turn=True)
            self.refill_target = None
            self.refill_skip = (index,tick + 125)
        choices = []
        yaw = player.physics.rotation.yaw
        for index, (pad, state) in enumerate(zip(pads, states)):
            if not state.is_active or pad.is_full_boost or (self.refill_skip and index == self.refill_skip[0]
                                                            and tick < self.refill_skip[1]):
                continue
            p = pad.location
            distance = _horizontal(pos,p.x,p.y)
            if not 30 < distance < 1150 or attack * (p.y - pos.y) > 410:
                continue
            if any(ally is not player and ally.team == player.team and ally.demolished_timeout <= 0
                   and ally.boost <= 8 and _horizontal(ally.physics.location,p.x,p.y) + 60 < distance
                   for ally in packet.players):
                continue
            angle = math.atan2(p.y-pos.y,p.x-pos.x) - yaw
            choices.append((distance + (1 - math.cos(angle)) * 380,index,distance))
        if choices:
            _, index, distance = min(choices)
            self.refill_target = (index,tick + 138,distance)
            p = pads[index].location
            return self.ground_aim(player,p.x,p.y,.85,False,allow_turn=True)
        return None

    @staticmethod
    def leave_boost_for_defense(packet, player, ball, field_info, wanted=None):
        attack = 1 if player.team == 0 else -1
        if attack * ball.location.y > -900:
            return None
        bx, by, bz = ball_path(ball, .65)
        depth = attack * by
        if depth > -2350 or (depth > -3200 and abs(bx) > 2800):
            return None
        pos, velocity = player.physics.location, player.physics.velocity
        speed = math.hypot(velocity.x, velocity.y)
        yaw = player.physics.rotation.yaw
        forward = (math.cos(yaw), math.sin(yaw), 0)
        route = unit((velocity.x, velocity.y, 0)) if speed > 320 else forward
        pads = field_info.boost_pads if field_info is not None else ()
        states = getattr(packet, "boost_pads", ())
        if len(pads) != len(states):
            pads = states = ()
        boost_route = False
        for pad, state in zip(pads, states):
            if not pad.is_full_boost:
                continue
            delta = (pad.location.x - pos.x, pad.location.y - pos.y, 0)
            distance = math.hypot(*delta)
            if distance < 420 or (distance < 1350 and dot(delta, route) > .84 * distance):
                boost_route = True
                break

        def intercept_cost(ally):
            p, v = ally.physics.location, ally.physics.velocity
            return (math.hypot(bx - p.x - .28 * v.x, by - p.y - .28 * v.y)
                    + max(0, attack * p.y - depth + 180) * 1.15
                    + max(0, p.z - bz - 80))

        allies = [ally for ally in packet.players if ally.team == player.team
                  and ally.demolished_timeout <= 0]
        challenger = min(allies, key=intercept_cost)
        immediate = (abs(bx) < 1500 and depth < -3550
                     and attack * ball.velocity.y < -400)
        close_clear = (challenger is player and bz < 235 and attack * pos.y <= depth + 130
                       and _horizontal(pos, bx, by) < 1350)
        # A committed first defender or an aerial should keep its native play.
        if close_clear:
            target = (bx, by)
        else:
            target = (-math.copysign(700, bx), attack * -4450)
            if challenger is not player:
                # The closest cover takes the far post. Leave a separate outlet
                # for the other rotating car so both don't converge on it.
                covering = min((ally for ally in allies if ally is not challenger),
                               key=lambda ally: _horizontal(ally.physics.location, *target))
                if covering is not player:
                    target = (math.copysign(1250, bx), attack * -3650)
            if _horizontal(pos, *target) < 290:
                return None
            if not boost_route and challenger is player:
                travel = unit((bx - pos.x, by - pos.y, 0))
                if dot(route, travel) > .70 and (wanted is None or wanted.throttle > .25):
                    return None
        travel = (target[0] - pos.x, target[1] - pos.y, 0)
        direction = unit(travel)
        if not (close_clear or boost_route or immediate or
                (player.boost < 35 and (speed < 440 or dot(route, direction) < .35))):
            return None
        # Pick up a small pad only on the recovery line and always keep driving.
        if not (close_clear or immediate) and player.boost < 35:
            candidates = []
            for pad, state in zip(pads, states):
                if pad.is_full_boost or not state.is_active:
                    continue
                delta = (pad.location.x - pos.x, pad.location.y - pos.y, 0)
                along = dot(delta, direction)
                lateral = math.hypot(*sub(delta, scale(direction, along)))
                if (95 < along < min(1050, math.hypot(*travel)) and lateral < 135
                        and dot(delta, forward) > .70 * along):
                    candidates.append((along + 2 * lateral, pad))
            if candidates:
                pad = min(candidates, key=lambda item: item[0])[1]
                target = (pad.location.x, pad.location.y)
        return BotStyle.ground_aim(player, *target, 1, False, allow_turn=True)

    @staticmethod
    def boost_pickup(packet, player, ball, wanted, field_info, yield_only=False):
        if wanted.throttle < .3 or wanted.jump or wanted.handbrake:
            return None
        pads, states = field_info.boost_pads, packet.boost_pads
        if len(pads) != len(states):
            return None
        me, speed = player.physics.location, player.physics.velocity
        ball_distance = _horizontal(me, ball.location.x, ball.location.y)
        if ball_distance < 610:
            return None
        yaw = player.physics.rotation.yaw
        forward = (math.cos(yaw), math.sin(yaw), 0)
        velocity = (speed.x, speed.y, 0)
        route = unit(velocity) if math.hypot(*velocity) > 420 else forward
        attack = 1 if player.team == 0 else -1
        under_pressure = attack * (ball.location.y + .5 * getattr(getattr(ball, "velocity", None), "y", 0)) < -2300
        candidates = []
        for pad, state in zip(pads, states):
            if not state.is_active:
                continue
            delta = (pad.location.x - me.x, pad.location.y - me.y, 0)
            distance = math.hypot(*delta)
            lateral = math.hypot(*sub(delta, scale(route, dot(delta, route))))
            full = getattr(pad, "is_full_boost", False)
            if full and under_pressure:
                continue
            lookahead = 550 if full else 860
            width = 175 if full else 235
            if 55 < distance < lookahead and dot(delta, forward) > 50 and dot(delta, route) > 35 and lateral < width:
                reserved = player.boost >= (62 if full else 78)
                for ally in packet.players:
                    if ally.team != player.team or ally.boost >= player.boost or ally.demolished_timeout > 0:
                        continue
                    ap, av = ally.physics.location, ally.physics.velocity
                    path = (pad.location.x - ap.x, pad.location.y - ap.y, 0)
                    travel = math.hypot(*path)
                    velocity = (av.x, av.y, 0)
                    closing = dot(velocity, unit(path))
                    if (abs(ap.z - me.z) < 105 and 30 < travel < 1250 and closing > 440
                            and closing > .86 * math.hypot(*velocity) and travel / closing < 1.15):
                        reserved = True
                        break
                if reserved and yield_only and lateral < (230 if full else 155):
                    left = (-route[1], route[0], 0)
                    side = -1 if dot(delta, left) >= 0 else 1
                    return dict(steer=.55 * side, throttle=.45, boost=False)
                if not reserved and not yield_only and (not full or ball_distance >= 850):
                    # A small pad on the current line gets picked over a comparable detour.
                    candidates.append((distance + lateral * 1.35 + (260 if full else 0), pad))
        if not candidates:
            return None
        pad = min(candidates, key=lambda item: item[0])[1]
        return BotStyle.ground_aim(player, pad.location.x, pad.location.y, .84, False)

    @staticmethod
    def surface_recovery(player, ball):
        p = vector(player.physics.location)
        v = vector(player.physics.velocity)
        front, _, up = basis(player.physics.rotation)
        candidates = []
        for axis, boundary in ((0, 4015), (1, 5040), (2, 1990)):
            side = 1 if axis == 2 or p[axis] >= 0 else -1
            distance = boundary - side * p[axis]
            if axis == 1 and abs(p[0]) < 955 and p[2] < 650:
                continue
            if not 0 <= distance < 560:
                continue
            speed = side * v[axis]
            normal = tuple(-side if i == axis else 0 for i in range(3))
            acceleration = -650 if axis == 2 else 0
            reachable_with_boost = (player.boost >= 16 and distance < 355 and
                                    dot(front, normal) < -.68 and speed > -70)
            effective = acceleration + (890 if reachable_with_boost else 0)
            discriminant = speed ** 2 + 2 * effective * distance
            if discriminant < 0:
                continue
            closing = speed + math.sqrt(discriminant)
            if closing <= 1:
                continue
            eta = 2 * distance / closing
            if eta < .60 and (speed > 240 or reachable_with_boost):
                candidates.append((eta, normal, reachable_with_boost and eta > .19, distance))
        if not candidates:
            return None
        time, normal, can_boost, distance = min(candidates)
        if v[2] < 0:
            ground_eta = (v[2] + math.sqrt(v[2] ** 2 + 1300 * max(0, p[2] - 25))) / 650
            if ground_eta + .045 < time:
                return None
        future = ball_path(ball, min(time, .22))
        car_at_contact = add(p, add(scale(v, min(time, .22)), (0, 0, -325 * min(time, .22) ** 2)))
        relative = sub(future, car_at_contact)
        contact_vector = unit(sub(vector(ball.location), p))
        goal_vector = unit(sub((0, 5120 if player.team == 0 else -5120, 300), future))
        useful_touch = (math.hypot(*relative) < 185 and dot(contact_vector, front) > .52
                        and dot(contact_vector, goal_vector) > .48 and dot(relative, normal) > -45)
        direction = sub(v, scale(normal, dot(v, normal)))
        if math.hypot(*direction) < 180:
            direction = sub(front, scale(normal, dot(front, normal)))
        if math.hypot(*direction) < .15:
            direction = (0, 1 if player.team == 0 else -1, 0)
        tangent = unit(direction)
        if useful_touch:
            # Keep the wheel-side orientation and aim the nose partly into
            # the ball only when it advances the play before the landing.
            tangent = unit(add(scale(tangent, .63), scale(contact_vector, .37)))
        boost = can_boost and not useful_touch and dot(up, normal) > .35 and distance > 150
        if boost:
            tangent = unit(add(tangent, scale(normal, -1.15)))
        return dict(air_controls(player, tangent, normal), jump=False, boost=boost,
                    throttle=.72, handbrake=False, keep_move=useful_touch)

    @staticmethod
    def teammate_spacing(packet, index, ball, human_only=False):
        car = packet.players[index]
        position = vector(car.physics.location)
        velocity = vector(car.physics.velocity)
        front, left, _ = basis(car.physics.rotation)
        for other_index, ally in enumerate(packet.players):
            if (other_index == index or ally.team != car.team or ally.demolished_timeout > 0
                    or (human_only and ally.is_bot) or ally.air_state != AirState.OnGround):
                continue
            gap = sub(vector(ally.physics.location), position)
            if not (80 < math.hypot(*gap) < 960 and abs(gap[2]) < 70 and dot(front, unit(gap)) > .46):
                continue
            relative = sub(velocity, vector(ally.physics.velocity))
            eta = dot(gap, relative) / max(1, dot(relative, relative))
            miss = sub(gap, scale(relative, eta))
            if .04 < eta < .53 and math.hypot(*miss) < 155:
                side = -1 if dot(gap, left) >= 0 else 1
                return dict(steer=.48*side, throttle=-.32, boost=False, jump=False)
        return None

    @staticmethod
    def yield_committed_touch(packet, index, ball, wanted, early=False):
        car = packet.players[index]
        pos = car.physics.location
        x, y, z = ball_path(ball, .16)
        distance = _horizontal(pos, x, y)
        if z > 330 or not 180 < distance < 1450 or (wanted.throttle < .25 and not wanted.boost and not wanted.jump):
            return None
        front, _, _ = basis(car.physics.rotation)
        if dot(front, unit((x-pos.x, y-pos.y, 0))) < .58:
            return None
        for other, ally in enumerate(packet.players):
            if other == index or ally.team != car.team or ally.demolished_timeout > 0:
                continue
            ap = ally.physics.location
            gap = (x-ap.x, y-ap.y, 0)
            ally_distance = math.hypot(*gap)
            closing = dot(vector(ally.physics.velocity), unit(gap))
            if ally_distance >= 720 or abs(ap.z-z) >= 170:
                continue
            if early and ally.is_bot:
                # Never send both cars away from the same duel.
                if BotStyle.first_to_ball(packet, car.team, x, y) != other:
                    continue
            # The human wins close calls if already moving into the touch.
            margin = 60 if ally.is_bot else -110
            if (ally_distance + margin < distance
                    and (closing > 350 or ally_distance < 165)):
                attack = 1 if car.team == 0 else -1
                side = 1 if pos.x > x else -1
                aim = BotStyle.ground_aim(car, x + side*620, y-attack*660, .55, False, allow_turn=True)
                if distance < 480:
                    aim["throttle"] = -.30
                return aim
        return None

    @staticmethod
    def rotation_cover(packet, index, ball, wanted):
        car = packet.players[index]
        loc = car.physics.location
        attack = 1 if car.team == 0 else -1
        x, y, z = ball_path(ball, .20)
        if attack * y < -2350 or wanted.jump or car.air_state != AirState.OnGround:
            return None
        squad = [(i, other) for i, other in enumerate(packet.players)
                 if other.team == car.team and other.demolished_timeout <= 0]
        if len(squad) < 2:
            return None
        lead = BotStyle.first_to_ball(packet, car.team, x, y)
        if lead < 0 or index == lead:
            return None
        leader = packet.players[lead].physics
        if _horizontal(leader.location, x, y) > 1250:
            return None
        # Separate passing and covering lanes. Use the same race as the
        # challenger and leave a teammate already rotating out in control.
        support = [(i, mate) for i, mate in squad if i != lead]
        back = min(support, key=lambda pair: (attack*pair[1].physics.location.y, pair[0]))[0]
        last = index == back
        distance = _horizontal(loc, x, y)
        idle = wanted.throttle < .35 and math.hypot(car.physics.velocity.x, car.physics.velocity.y) < 430
        if z > 300 and not last and not idle:
            return None
        if distance > (1850 if last else 1380) and not idle:
            return None
        if not idle and dot(vector(car.physics.velocity), unit((x-loc.x,y-loc.y,0))) < -240:
            return None
        # Stay on the same side of the passing lane as the supporting car.
        side = 1 if loc.x >= x else -1
        if abs(x) > 2300:
            side = -1 if x > 0 else 1
        tx = x * .40 if last else x + side * 1350
        ty = y - attack * (2150 if last else 920)
        tx, ty = max(-3100,min(3100,tx)), attack * max(-4100,min(3650,attack*ty))
        if math.hypot(tx-loc.x,ty-loc.y) < 300:
            return None
        return BotStyle.ground_aim(car,tx,ty,.72,False,allow_turn=True)

    @staticmethod
    def contested_kickoff(packet, index, wanted):
        car = packet.players[index]
        loc = car.physics.location
        speed = car.physics.velocity
        distance = math.hypot(loc.x, loc.y)
        if (car.air_state != AirState.OnGround or wanted.jump or not 205 < distance < 1050
                or math.hypot(speed.x, speed.y) < 600):
            return None
        eta = distance / max(850, -dot(vector(loc), vector(speed)) / distance)
        for enemy in packet.players:
            if enemy.team == car.team or enemy.demolished_timeout > 0:
                continue
            pos, vel = enemy.physics.location, enemy.physics.velocity
            d = math.hypot(pos.x, pos.y)
            if 50 < d < 1350 and -(pos.x * vel.x + pos.y * vel.y) / d > 600:
                if d / max(800, -(pos.x * vel.x + pos.y * vel.y) / d) <= eta + .18:
                    return BotStyle.ground_aim(car, 0, 0, 1, distance > 365)
        return None

    @staticmethod
    def first_to_ball(packet, team, x, y):
        def closing_speed(player):
            pos = player.physics.location
            return dot(vector(player.physics.velocity), unit((x-pos.x, y-pos.y, 0)))

        def arrival(player):
            pos = player.physics.location
            delta = (x - pos.x, y - pos.y, 0)
            heading = math.atan2(delta[1], delta[0]) - player.physics.rotation.yaw
            turn = abs(math.atan2(math.sin(heading), math.cos(heading)))
            closing = closing_speed(player)
            return math.hypot(*delta) / max(430, 850 + .55 * closing) + .16 * turn

        squad = [(n, teammate) for n, teammate in enumerate(packet.players)
                 if teammate.team == team and teammate.demolished_timeout <= 0
                 and teammate.physics.location.z < 300]
        now = getattr(getattr(packet, "match_info", None), "seconds_elapsed", -1)
        def priority(entry):
            teammate = entry[1]
            time = arrival(teammate)
            recent_touch = touch_id(teammate) if getattr(teammate, "latest_touch", None) else -1
            # A nearby player still moving into their own touch keeps priority in a close race.
            if (recent_touch >= 0 and 0 <= now - recent_touch < .70 and time < .65
                    and _horizontal(teammate.physics.location, x, y) < 660):
                direction = unit((x-teammate.physics.location.x, y-teammate.physics.location.y, 0))
                if dot(vector(teammate.physics.velocity), direction) > 330:
                    time -= .18
            if not teammate.is_bot and closing_speed(teammate) > 350:
                time -= .07
            return time, entry[0]
        return min(squad, key=priority, default=(-1, None))[0]

    @staticmethod
    def close_play(packet, index, ball, wanted, attack_skill=70, defense=70, simple_only=False):
        car = packet.players[index]
        origin = car.physics.location
        attack = 1 if car.team == 0 else -1
        horizon = .20
        x, y, z = ball_path(ball, horizon)
        distance = _horizontal(origin, x, y)
        if not (66 < distance < 1180 and z < 215 and abs(x) < 3650 and abs(y) < 4750):
            return None
        # Already carrying on the roof. Leave the next move to the dribble controller.
        if (ball.location.z > 115 and _horizontal(origin, ball.location.x, ball.location.y) < 85
                and abs(ball.velocity.z) < 210):
            return None

        if BotStyle.first_to_ball(packet, car.team, x, y) != index:
            # One shared yield check, only for a teammate actually attacking the ball.
            return None if simple_only else BotStyle.yield_committed_touch(packet, index, ball, wanted)

        enemies = [other for other in packet.players if other.team != car.team and other.demolished_timeout <= 0]
        opponent_near = any(_horizontal(enemy.physics.location, x, y) < 640 for enemy in enemies)
        # The nearest available attacker can finish a slow, uncontested
        # ground touch even if the learned policy briefly coasts or brakes.
        if simple_only and not opponent_near and 85 < distance < 620 and z < 150 and math.hypot(ball.velocity.x,ball.velocity.y) < 510:
            velocity = vector(car.physics.velocity)
            relative = unit((x-origin.x,y-origin.y,0))
            front, _, _ = basis(car.physics.rotation)
            if dot(front,relative) > .84 and dot(velocity,relative) > -60 and attack * (y-origin.y) > 25:
                if attack * y > 2350:
                    lane, clearance = goal_lane((x, y, z), vector(ball.velocity), attack, enemies, height=110)
                    if clearance > 560:
                        normal = shot_normal(lane, vector(ball.velocity), speed=1650)
                        aim = BotStyle.contact_aim(car, ball, x, y, normal, distance)
                        if aim is not None:
                            return aim
                return BotStyle.contact_aim(car,ball,x,y,relative,distance)
        if wanted.throttle < 0 or (wanted.handbrake and not simple_only):
            return None
        goal_y = attack * 5120
        if 100 < math.hypot(x, goal_y - y) < 2800 and distance < 820 and not opponent_near:
            lane, clearance = goal_lane((x, y, z), vector(ball.velocity), attack, enemies, height=110)
            normal = shot_normal(lane, vector(ball.velocity), speed=1650)
            if clearance > 560:
                aim = BotStyle.contact_aim(car, ball, x, y, normal, distance)
                if aim is not None:
                    return aim
        if simple_only and not opponent_near and z < 148 and 175 < distance < 650 and attack * y > -850:
            allies = [ally for n, ally in enumerate(packet.players)
                      if n != index and ally.team == car.team and ally.demolished_timeout <= 0]
            target = AdvancedMoves.ground_receiver(ball, allies, enemies, attack)
            if target is not None:
                lane = unit(sub(target, (x, y, z)))
                if dot(lane, unit((x-origin.x, y-origin.y, 0))) > .60:
                    normal = shot_normal(lane, vector(ball.velocity), speed=1250)
                    aim = BotStyle.contact_aim(car, ball, x, y, normal, distance)
                    if aim is not None:
                        return dict(aim, boost=False)
        if simple_only and (opponent_near or z > 155):
            return None
        duel_skill = defense if attack * y < 0 else attack_skill
        if opponent_near and distance < 610 + (duel_skill - 70) * 2 and attack * (y - origin.y) > 45:
            normal = unit((x - origin.x, y - origin.y, 0))
            return BotStyle.contact_aim(car, ball, x, y, normal, distance)
        if distance < 385 and wanted.throttle > .65:
            velocity = vector(car.physics.velocity)
            relative = unit((x - origin.x, y - origin.y, 0))
            if dot(velocity, relative) > 425 and dot((math.cos(origin_yaw := car.physics.rotation.yaw),
                                                     math.sin(origin_yaw), 0), relative) > .82:
                return BotStyle.contact_aim(car, ball, x, y, relative, distance)
        return None

    @staticmethod
    def contact_aim(car, ball, x, y, normal, distance, challenge=False):
        pos = car.physics.location
        velocity = vector(car.physics.velocity)
        closing = dot(velocity, unit((x - pos.x, y - pos.y, 0)))
        horizon = min(.20, max(.035, (distance - 100) / max(850, closing)))
        if challenge:
            # Lead a crossing ball, shortening the lead when it comes towards us.
            current = (ball.location.x-pos.x, ball.location.y-pos.y, 0)
            relative = closing - dot(vector(ball.velocity), unit(current))
            horizon = min(.46, max(.035, (math.hypot(*current)-135) / max(1000, relative)))
        bx, by, height = ball_path(ball, horizon)
        if challenge and (height > 175 or abs(bx) > 3700 or abs(by) > 4800):
            return None
        gap = (bx - pos.x, by - pos.y, 0)
        setback = min(86, max(0, (math.hypot(*gap) - 125) * .47))
        aim = sub(gap, scale(normal, setback))
        angle = math.atan2(aim[1], aim[0]) - car.physics.rotation.yaw
        angle = math.atan2(math.sin(angle), math.cos(angle))
        if abs(angle) > 1.08 or dot(gap, normal) < -65:
            return None
        speed = math.hypot(*velocity[:2])
        throttle = .42 if abs(angle) > .25 and speed > 1120 and distance < 350 else 1
        return dict(throttle=throttle, steer=clip(angle * (3.25 if distance < 325 else 2.9)),
                    handbrake=False, jump=False, boost=distance > 420 and abs(angle) < .14 and car.boost > 12)

    @staticmethod
    def ground_aim(car, x, y, throttle, boost, allow_turn=False):
        pos = car.physics.location
        heading = math.atan2(y - pos.y, x - pos.x) - car.physics.rotation.yaw
        angle = math.atan2(math.sin(heading), math.cos(heading))
        if abs(angle) > 1.30:
            if not allow_turn:
                return None
            return dict(throttle=.32, steer=clip(angle), boost=False, jump=False,
                        handbrake=math.hypot(car.physics.velocity.x, car.physics.velocity.y) > 540)
        return dict(throttle=throttle if abs(angle) < .65 else min(.58, throttle),
                    steer=clip(angle * 2.8), boost=boost and abs(angle) < .16 and car.boost > 12,
                    jump=False, handbrake=False)

    def recovery_wave_dash(self, player, ball, wanted, tick):
        pos, velocity = player.physics.location, player.physics.velocity
        if (tick < self.next_wave_dash or wanted.jump
                or not (26 < pos.z < 136 and -680 < velocity.z < -105)
                or abs(pos.x) > 3440 or abs(pos.y) > 4400
                or _horizontal(pos, ball.location.x, ball.location.y) < 570 or not flip_available(player)):
            self.dash_release_since = None
            return None
        horizontal = (velocity.x, velocity.y, 0)
        speed = math.hypot(*horizontal)
        front, _, up = basis(player.physics.rotation)
        travel = unit(horizontal)
        if not (280 < speed < 1790 and dot(front, travel) > .87 and up[2] > .90):
            self.dash_release_since = None
            return None

        # Rear wheels reach the ground before the nose. Press on the final
        # packets before that contact, while the airborne dodge is still valid.
        rear_wheel_height = pos.z - (18 + 43 * max(0, front[2]))
        time_left = max(0, (velocity.z + math.sqrt(velocity.z ** 2
                        + 1300 * max(0, rear_wheel_height))) / 650)
        if time_left > .24:
            self.dash_release_since = None
            return None
        if self.dash_release_since is None:
            self.dash_release_since = tick
        if (0 < time_left <= .034 and .065 < front[2] < .38
                and tick - self.dash_release_since >= 3):
            self.dash_release_since = None
            self.next_wave_dash = tick + 66
            return dict(jump=True, pitch=-1, yaw=0, roll=0, boost=False, throttle=1, handbrake=False)
        if time_left < .012:
            return None
        aim = (travel[0], travel[1], .17)
        return dict(air_controls(player, aim, (0, 0, 1)), jump=False, boost=False,
                    throttle=.9, handbrake=False)

    @staticmethod
    def recover(player, ball, urgent=False):
        me, velocity = player.physics.location, player.physics.velocity
        if not (55 < me.z < 820 and velocity.z < -140 and abs(me.x) < 3900 and abs(me.y) < 4800):
            return None
        # Time until the roof or wheels reach the floor, with gravity.
        time_left = (velocity.z + math.sqrt(velocity.z ** 2 + 1300 * (me.z - 25))) / 650
        if time_left > (.29 if urgent else .64):
            return None
        ball_distance = _horizontal(me, ball.location.x, ball.location.y)
        if ball_distance < (350 if urgent else 420) and abs(me.z - ball.location.z) < 250:
            return None
        front, _, up = basis(player.physics.rotation)
        horizontal = (velocity.x, velocity.y, 0)
        if math.hypot(*horizontal) < 240:
            horizontal = (front[0], front[1], 0)
        if math.hypot(*horizontal) < .15:
            horizontal = (0, 1 if player.team == 0 else -1, 0)
        predicted_ball = ball_path(ball, min(.75, time_left + .32))
        landing = (me.x + velocity.x * time_left, me.y + velocity.y * time_left, 0)
        next_lane = unit((predicted_ball[0]-landing[0], predicted_ball[1]-landing[1], 0))
        # Preserve the landing tangent at speed. At low speed, land ready for the next play.
        speed = math.hypot(velocity.x, velocity.y)
        if speed < 700 and dot(unit(horizontal), next_lane) > -.3:
            horizontal = add(scale(unit(horizontal), .65), scale(next_lane, .35))
        if up[2] > .96 and dot(front, unit(horizontal)) > .88:
            # If already upright but nearly stationary, regain pace before the wheels land.
            if (.13 < time_left < .46 and speed < 360 and player.boost >= 15
                    and dot(front, next_lane) > .86 and abs(front[2]) < .22):
                return dict(air_controls(player, horizontal, (0, 0, 1)), jump=False,
                            boost=True, throttle=1, handbrake=False)
            return None
        return dict(air_controls(player, horizontal, (0, 0, 1)), jump=False, boost=False,
                    throttle=.75, handbrake=False)

    @staticmethod
    def prejump_contact(packet, index, ball):
        car = packet.players[index]
        me = car.physics.location
        attack = 1 if car.team == 0 else -1
        others = [other for i, other in enumerate(packet.players) if i != index]
        cover = [ally for ally in others if ally.team == car.team and ally.demolished_timeout <= 0
                 and attack * (me.y - ally.physics.location.y) > 440]
        if not cover or ball.location.z > 310:
            return None
        aim = predicted_touch(ball, others, .54)
        if aim is None or not (255 < aim[2] < 680) or abs(aim[0]) > 3270 or abs(aim[1]) > 4250:
            return None
        delta = sub(aim, vector(me))
        flat = (delta[0], delta[1], 0)
        yaw = car.physics.rotation.yaw
        if not (275 < math.hypot(*flat) < 915 and
                dot((math.cos(yaw), math.sin(yaw), 0), unit(flat)) > .89):
            return None
        if any(_horizontal(ally.physics.location, aim[0], aim[1]) < math.hypot(*flat) + 110 for ally in cover):
            return None
        return aim

    @staticmethod
    def prejump_clear(packet, index, ball):
        me = packet.players[index]
        loc = me.physics.location
        ball_pos = vector(ball.location)
        if not (92 <= ball_pos[2] < 295 and abs(ball_pos[0]) < 2800 and abs(ball_pos[1]) < 3650):
            return None
        attack = 1 if me.team == 0 else -1
        mates = [mate for i, mate in enumerate(packet.players) if i != index and mate.team == me.team
                 and mate.demolished_timeout <= 0]
        if not any(attack * (loc.y - mate.physics.location.y) > 520 for mate in mates):
            return None
        for opponent in packet.players:
            if opponent.team == me.team or opponent.demolished_timeout > 0 or opponent.air_state != AirState.OnGround:
                continue
            ep = vector(opponent.physics.location)
            ev = vector(opponent.physics.velocity)
            route = unit((ev[0], ev[1], 0))
            to_ball = sub(ball_pos, ep)
            if not (125 < math.hypot(*to_ball) < 510 and dot(route, unit(to_ball)) > .79
                    and math.hypot(ev[0], ev[1]) > 590 and attack * route[1] < -.30):
                continue
            point = (ball_pos[0] + route[0] * 655, ball_pos[1] + route[1] * 655, 395)
            distance = _horizontal(loc, point[0], point[1])
            yaw = me.physics.rotation.yaw
            if (295 < distance < 1000 and (math.cos(yaw) * (point[0] - loc.x)
                    + math.sin(yaw) * (point[1] - loc.y)) > distance * .86
                    and all(_horizontal(mate.physics.location, point[0], point[1]) > distance + 135
                            for mate in mates)):
                return point
        return None

    def leave_idle_goal(self, player, ball, wanted, tick):
        attack = 1 if player.team == 0 else -1
        position, velocity = player.physics.location, player.physics.velocity
        in_goal = attack * position.y < -4770 and abs(position.x) < 860 and position.z < 60
        danger = attack * ball.location.y < -2150 or attack * ball.velocity.y < -550
        if not in_goal or danger or wanted.jump or wanted.boost:
            self.goal_idle_since, self.goal_exit_until = None, -1
            return None
        if tick > self.goal_exit_until:
            if math.hypot(velocity.x, velocity.y) > 130 or abs(wanted.throttle) > .24:
                self.goal_idle_since = None
                return None
            if self.goal_idle_since is None:
                self.goal_idle_since = tick
            if tick - self.goal_idle_since < 100:
                return None
            self.goal_exit_until = tick + 120
            self.goal_idle_since = None
        angle = math.atan2(attack * 650, -position.x * .35) - player.physics.rotation.yaw
        angle = math.atan2(math.sin(angle), math.cos(angle))
        if abs(angle) > 1.65:
            reverse = math.atan2(math.sin(angle + math.pi), math.cos(angle + math.pi))
            return dict(throttle=-.68, steer=max(-1, min(1, -reverse * 2)), handbrake=False)
        return dict(throttle=.72, steer=max(-1, min(1, angle * 2)), handbrake=False)

    @staticmethod
    def cover_aerial(packet, index, ball):
        player = packet.players[index]
        attack = 1 if player.team == 0 else -1
        me, target = player.physics.location, ball.location
        if attack * me.y < -3900 or attack * target.y < -650 or target.z < 380 or attack * ball.velocity.y < -900:
            return None
        team = [other for i, other in enumerate(packet.players) if i != index
                and other.team == player.team and other.demolished_timeout <= 0]
        grounded = [other for other in team if other.air_state == AirState.OnGround]
        if any(attack * (other.physics.location.y - me.y) < -40 for other in grounded):
            return None
        if not any(other.air_state == AirState.InAir and other.physics.location.z > 280
                   and _horizontal(other.physics.location, target.x, target.y) < 710
                   and abs(other.physics.location.z - target.z) < 350 for other in team):
            return None
        if _horizontal(me, target.x, target.y) > 2150:
            return None
        x = target.x * .55 - me.x
        y = target.y - attack * 1350 - me.y
        if math.hypot(x, y) < 310:
            return None
        angle = math.atan2(y, x) - player.physics.rotation.yaw
        error = math.atan2(math.sin(angle), math.cos(angle))
        return dict(throttle=.55 if abs(error) < 1.2 else .30,
                    steer=max(-1, min(1, error * 2)), boost=False, jump=False, handbrake=False)

    @staticmethod
    def has_aerial(packet, index, player, ball, height, reach):
        me = player.physics.location
        x, y, z = ball_path(ball, .36)
        # Allow a longer run-up only when already closing on the predicted touch.
        toward = unit((x-me.x, y-me.y, 0))
        speed = dot(vector(player.physics.velocity), toward)
        if speed > 0:
            reach += min(220, .16 * speed)
        distance = _horizontal(me, x, y)
        attack = 1 if player.team == 0 else -1
        if not (height <= z <= 830 and 300 < distance < reach and abs(x) < 3400 and abs(y) < 4400):
            return False
        if attack * y < -2100 or attack * (y - me.y) < -120:
            return False
        yaw = player.physics.rotation.yaw
        if (math.cos(yaw) * (x - me.x) + math.sin(yaw) * (y - me.y)) < distance * .91:
            return False
        allies = [p for i, p in enumerate(packet.players) if i != index and p.team == player.team and p.demolished_timeout <= 0]
        # Require cover and yield to a closer, already airborne or human teammate.
        if not any(ally.air_state == AirState.OnGround and attack * (me.y - ally.physics.location.y) > 280 for ally in allies):
            return False
        return not any(_horizontal(ally.physics.location, x, y) < distance + (170 if not ally.is_bot else -100)
                       and (not ally.is_bot or ally.air_state != AirState.OnGround) for ally in allies)


def adjust(owner, packet, index, wanted):
    if _directory is None:
        return wanted
    try:
        styles = getattr(owner, "_career_plus_styles", None)
        if styles is None:
            styles = owner._career_plus_styles = {}
        if index not in styles:
            styles[index] = BotStyle()
        style = styles[index]
        mode = getattr(getattr(owner, "tactics", owner), "mode", None)
        if mode in ("park", "ultra_defensive", "defensive"):
            style.takeoff = None
            style.pass_play = None
            if style.advanced.move:
                style.advanced.cancel(packet.match_info.frame_num)
            return wanted
        keeper = getattr(getattr(owner, "tactics", None), "k", owner)
        prediction = getattr(owner, "ball_prediction", None)
        slices = getattr(prediction, "slices", None)
        if not packet.balls or not slices:
            return style.apply(packet, index, wanted, getattr(keeper, "field_info", None))
        now = packet.match_info.seconds_elapsed
        ball = packet.balls[0].physics
        base = slices[0]
        if (not -.025 <= now - base.game_seconds <= .17 or ball is None):
            return style.apply(packet, index, wanted, getattr(keeper, "field_info", None))
        token = ball_forecast.set((ball, now, slices))
        try:
            lead = max(0, base.game_seconds - now)
            aligned = native_ball_position(ball, lead)
            expected = add(vector(ball.location), scale(vector(ball.velocity), lead))
            if aligned is None or math.hypot(*sub(aligned, expected)) > 120:
                ball_forecast.set(None)
            return style.apply(packet, index, wanted, getattr(keeper, "field_info", None))
        finally:
            ball_forecast.reset(token)
    except (AttributeError, IndexError, TypeError, ValueError):
        return wanted
