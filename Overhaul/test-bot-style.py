from pathlib import Path
from types import SimpleNamespace as Obj
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent / "src"))
from rlbot.flat import AirState, ControllerState, MatchPhase
from rlc_bot_style import BotStyle
from rlc_quick_chat import apply_kickoff_taker, kickoff_sequence


def vec(x, y, z=0):
    return Obj(x=x, y=y, z=z)


def car(name, position, bot=True, team=0):
    return Obj(name=name, player_id=name, is_bot=bot, team=team, air_state=AirState.OnGround,
               demolished_timeout=-1, boost=80, dodge_timeout=1,
               physics=Obj(location=position, velocity=vec(800, 0), rotation=Obj(yaw=0, pitch=0, roll=0), angular_velocity=vec(0,0,0)))


zen = car("zen", vec(100, 200, 18))
cover = car("cover", vec(-900, -400, 18))
ball = Obj(physics=Obj(location=vec(780, 240, 480), velocity=vec(0, 100, 40)))
packet = Obj(match_info=Obj(frame_num=120, match_phase=MatchPhase.Active),
             players=[zen, cover], balls=[ball])
wanted = ControllerState(throttle=1, boost=True)
profile = ("session-match-0", {"zen": {"isPublic": True, "mechanics": 98}})

with patch("rlc_bot_style._profiles", return_value=profile), patch("rlc_bot_style._quick_chat_active", return_value=False):
    style = BotStyle()
    first = style.apply(packet, 0, wanted)
    assert first.jump and first.pitch > 0
    zen.air_state = AirState.InAir
    packet.match_info.frame_num = 127
    assert not style.apply(packet, 0, wanted).jump
    packet.match_info.frame_num = 130
    follow = style.apply(packet, 0, wanted)
    assert follow.jump and follow.pitch == follow.yaw == follow.roll == 0
    packet.match_info.frame_num = 134
    assert style.apply(packet, 0, wanted) is wanted
    zen.air_state = AirState.OnGround
    assert style.apply(packet, 0, wanted) is wanted  # Cooldown
    packet.players = [zen]
    assert BotStyle().apply(packet, 0, wanted) is wanted  # Last defender
    packet.players = [zen, cover, car("human", vec(720, 230, 18), bot=False)]
    assert BotStyle().apply(packet, 0, wanted) is wanted  # Give the human room
    packet.players = [zen, cover]
    packet.match_info.match_phase = MatchPhase.Kickoff
    assert BotStyle().apply(packet, 0, wanted) is wanted
    packet.match_info.match_phase = MatchPhase.Active
    with patch("rlc_bot_style._quick_chat_active", return_value=True):
        assert BotStyle().apply(packet, 0, wanted) is wanted
with patch("rlc_bot_style._profiles", return_value=None):
    assert BotStyle().apply(packet, 0, wanted) is wanted

print("Native fast aerial timing, protected kickoff, cooldown, cover and Quick Chat verified.")

collector = car("collector", vec(0, 0, 18))
collector.boost = 45
ally = car("ally", vec(100, 0, 18))
ally.boost = 10
pad = Obj(location=vec(350, 0), is_full_boost=True)
pads = Obj(boost_pads=[pad])
boost_packet = Obj(players=[collector, ally], boost_pads=[Obj(is_active=True)])
distant_ball = Obj(location=vec(0, 2100, 96))
assert BotStyle.boost_pickup(boost_packet, collector, distant_ball, wanted, pads) is None
assert BotStyle.boost_pickup(boost_packet, collector, distant_ball, wanted, pads, yield_only=True)["steer"]
ally.team = 1
assert BotStyle.boost_pickup(boost_packet, collector, distant_ball, wanted, pads)["throttle"] == .84
collector.boost = 70
assert BotStyle.boost_pickup(boost_packet, collector, distant_ball, wanted, pads) is None
collector.boost = 22
small = Obj(location=vec(570, -22), is_full_boost=False)
pads.boost_pads.append(small)
boost_packet.boost_pads.append(Obj(is_active=True))
assert BotStyle.boost_pickup(boost_packet, collector, distant_ball, wanted, pads)["steer"] < 0
boost_packet.boost_pads[1].is_active = False
assert not BotStyle.boost_pickup(boost_packet, collector, distant_ball, wanted, pads)["steer"]

defender = car("defender", vec(3072, -4180, 18))
defender.physics.velocity = vec(0, 0)
corner = Obj(location=vec(3072, -4096), is_full_boost=True)
defense_pads = Obj(boost_pads=[corner])
defense_packet = Obj(players=[defender], boost_pads=[Obj(is_active=False)])
threat = Obj(location=vec(400, -3300, 95), velocity=vec(-200, -900))
escape = BotStyle.leave_boost_for_defense(defense_packet, defender, threat, defense_pads)
assert escape and escape["throttle"] > 0 and not escape["boost"]
safe = Obj(location=vec(0, 2100, 95), velocity=vec(0, 300))
assert BotStyle.leave_boost_for_defense(defense_packet, defender, safe, defense_pads) is None
defender.team = 1
defender.physics.location = vec(3072, 4180, 18)
corner.location = vec(3072, 4096)
threat.location.y *= -1
threat.velocity.y *= -1
assert BotStyle.leave_boost_for_defense(defense_packet, defender, threat, defense_pads)["throttle"] > 0

# A stranded zero-boost defender can recover outside the old pad proximity check.
defender.team = 0
defender.boost = 0
defender.physics.location = vec(2450, -3400, 18)
defender.physics.rotation.yaw = -2.80
threat = Obj(location=vec(500, -3250, 95), velocity=vec(-100, -350))
idle_controls = ControllerState()
no_boost = BotStyle.leave_boost_for_defense(defense_packet, defender, threat, None, idle_controls)
assert no_boost and no_boost["throttle"] > 0 and not no_boost["boost"]
on_route = Obj(location=vec(1850, -3680), is_full_boost=False)
defense_packet.boost_pads = [Obj(is_active=True)]
path = BotStyle.leave_boost_for_defense(defense_packet, defender, threat, Obj(boost_pads=[on_route]), idle_controls)
assert path and path["steer"] > no_boost["steer"] and not path["boost"]
defense_packet.boost_pads[0].is_active = False
assert BotStyle.leave_boost_for_defense(defense_packet, defender, threat,
                                       Obj(boost_pads=[on_route]), idle_controls) == no_boost

# The next player moves up from an idle position, while first man keeps the ball.
first = car("first", vec(510, 2100, 18), bot=False)
second = car("second", vec(-900, 600, 18))
second.physics.velocity = vec(0, 0)
last = car("last", vec(400, -1250, 18))
attack_packet = Obj(players=[first, second, last])
attack_ball = Obj(location=vec(780, 2200, 95), velocity=vec(0, 400))
assert BotStyle.rotation_cover(attack_packet, 0, attack_ball, wanted) is None
assert BotStyle.rotation_cover(attack_packet, 1, attack_ball, ControllerState())["throttle"] > 0

archie = car("Archie", vec(100, 0, 18))
archie.boost = 0
archie.physics.velocity = vec(0, 0)
refill_pad = Obj(location=vec(520, -300), is_full_boost=False)
refill_field = Obj(boost_pads=[refill_pad])
refill_packet = Obj(players=[archie], boost_pads=[Obj(is_active=True)])
style = BotStyle()
assert style.refill_empty_boost(refill_packet, archie, attack_ball, refill_field, 1) is None
assert style.refill_empty_boost(refill_packet, archie, attack_ball, refill_field, 66)["steer"] < 0
assert style.refill_empty_boost(refill_packet, archie, threat, refill_field, 67) is None
assert style.refill_target is None
refill_packet.boost_pads[0].is_active = False
assert style.refill_empty_boost(refill_packet, archie, attack_ball, refill_field, 68) is None

enemy = car("Opponent", vec(228, 0, 18), team=1)
enemy.physics.velocity = vec(0, 0)
enemy.physics.rotation.yaw = 3.14159
lock_packet = Obj(players=[archie, enemy])
assert not style.break_rule_one(lock_packet, archie, wanted, 100)
assert not style.break_rule_one(lock_packet, archie, wanted, 147)
assert style.break_rule_one(lock_packet, archie, wanted, 148)

kick_bots = [Obj(index=i, team=0, kick_go=100, kick_call="fake", kick_touched_at=None,
                kick_done=False, rlc_kick_order=[(0,0,2048),(1,1,-2048),(2,2,256)],
                kick_taker=lambda packet, call: call) for i in range(3)]
kick_packet = Obj(players=[archie, archie, archie], balls=[Obj(physics=attack_ball)],
                  match_info=Obj(frame_num=100, match_phase=MatchPhase.Kickoff))
with patch("rlc_quick_chat.custom_kickoff", return_value={"base":"fake","taker":"car3","coTaker":"car1"}):
    for bot in kick_bots:
        apply_kickoff_taker(bot,kick_packet)
    assert [bot.kick_role for bot in kick_bots] == [1,2,0]
    assert kickoff_sequence(kick_bots[0],kick_packet) == "speedflip"
    assert kickoff_sequence(kick_bots[1],kick_packet) is None
    kick_bots[0].kick_touched_at = 110
    assert kickoff_sequence(kick_bots[0],kick_packet) is None
with patch("rlc_quick_chat.custom_kickoff", return_value={"base":"fake","taker":"car1","coTaker":"car3"}):
    duo = kick_bots[0]
    duo.rlc_kick_order = duo.rlc_kick_order[:2]
    apply_kickoff_taker(duo,kick_packet)
    assert duo.kick_role == 0 and duo.rlc_kick_second_taker is None

collector.physics.rotation.yaw = 1.57
ball_at_zero = Obj(location=vec(0, 200, 156), velocity=vec(0, 0, 0))
clock = Obj(game_time_remaining=0, is_overtime=False)
packet = Obj(players=[collector, ally], match_info=clock,
             teams=[Obj(team_index=0, score=1), Obj(team_index=1, score=2)])
assert BotStyle.zero_second_touch(packet, 0, ball_at_zero, ControllerState())["jump"]
packet.teams[0].score = 3
assert not BotStyle.zero_second_touch(packet, 0, ball_at_zero, ControllerState())["jump"]
clock.is_overtime = True
assert BotStyle.zero_second_touch(packet, 0, ball_at_zero, ControllerState()) is None

lead = car("human", vec(420, 1200, 18), bot=False)
trailer = car("trailer", vec(0, 1200, 18))
touch_ball = Obj(location=vec(670, 1200, 94), velocity=vec(0, 0, 0))
touch_packet = Obj(players=[trailer, lead])
assert BotStyle.yield_committed_touch(touch_packet, 0, touch_ball, wanted)["boost"] is False
lead.team = 1
assert BotStyle.yield_committed_touch(touch_packet, 0, touch_ball, wanted) is None
lead.team = 0
lead.physics.location = vec(600, 2150, 18)
assert BotStyle().advanced.ground_receiver(touch_ball, [lead], [], 1) is not None
blocker = car("blocker", vec(640, 1650, 18), team=1)
assert BotStyle().advanced.ground_receiver(touch_ball, [lead], [blocker], 1) is None

slow_car = car("slow", vec(0, 1000, 18))
slow_car.latest_touch = None
slow_car.physics.rotation.yaw = 1.5708
slow_car.physics.velocity = vec(0, 180)
slow_ball = Obj(location=vec(0, 1490, 93), velocity=vec(0, 90))
slow_packet = Obj(players=[slow_car], match_info=Obj(seconds_elapsed=14))
adjusted = BotStyle.close_play(slow_packet, 0, slow_ball, ControllerState(throttle=-.1), simple_only=True)
assert adjusted and adjusted["throttle"] > 0 and not adjusted["jump"]

# The car with the shorter approach must challenge even with a closer retreating teammate.
with patch("rlc_bot_style._profiles", return_value=profile), patch("rlc_bot_style._quick_chat_active", return_value=False):
    for team, sign in ((0,1),(1,-1)):
        lead = car("zen", vec(0, 500*sign, 18), team=team)
        lead.physics.rotation.yaw = sign * 1.5708
        lead.physics.velocity = vec(0, sign*1050)
        mate = car("back", vec(330, 1120*sign, 18), team=team)
        mate.physics.rotation.yaw = -sign * 1.5708
        mate.physics.velocity = vec(0, -sign*900)
        rival = car("rival", vec(0, 1880*sign, 18), team=1-team)
        duel = Obj(location=vec(0, 1490*sign, 93),velocity=vec(0,0))
        race = Obj(players=[lead,mate,rival], balls=[Obj(physics=duel)],
                   match_info=Obj(frame_num=500,seconds_elapsed=15,match_phase=MatchPhase.Active))
        assert BotStyle.first_to_ball(race,team,0,1490*sign)==0
        lead.boost=0
        drive=BotStyle().apply(race,0,ControllerState(throttle=-.3))
        assert drive.throttle>.95 and abs(drive.steer)<.01 and not drive.boost
        duel.velocity.x = 480
        cross=BotStyle().apply(race,0,ControllerState(throttle=0))
        assert cross.throttle > .9 and cross.steer * sign < -.3
        duel.velocity.x = 0
        mate.physics.velocity=vec(0, sign*900)
        mate.physics.rotation.yaw=sign*1.5708
        assert BotStyle.first_to_ball(race,team,0,1490*sign)==1
        mate.demolished_timeout=1
        assert BotStyle.first_to_ball(race,team,0,1490*sign)==0
print("Mirrored challenge, low boost, committed teammate and demolition verified.")

with patch("rlc_bot_style._profiles", return_value=profile), patch("rlc_bot_style._quick_chat_active", return_value=False):
    for team, sign in ((0,1),(1,-1)):
        keeper=car("zen", vec(120,-4200*sign,18), team=team)
        keeper.physics.rotation.yaw=sign*1.5708
        keeper.physics.velocity=vec(0,700*sign)
        incoming=Obj(location=vec(120,-3200*sign,93), velocity=vec(0,-1600*sign))
        play=Obj(players=[keeper], balls=[Obj(physics=incoming)],
                 match_info=Obj(frame_num=550,seconds_elapsed=20,match_phase=MatchPhase.Active))
        save=ControllerState(throttle=.8, steer=.14, boost=False)
        assert BotStyle().apply(play,0,save) is save
        incoming.velocity=vec(0,0)
        assert BotStyle().apply(play,0,save) is save
        keeper.air_state=AirState.InAir
        keeper.physics.location=vec(120,500*sign,420)
        incoming.location=vec(120,1010*sign,560)
        fly=ControllerState(throttle=1,pitch=.25,yaw=-.14,boost=False)
        assert BotStyle().apply(play,0,fly) is fly
        keeper.air_state=AirState.OnGround
        keeper.physics.location=vec(120,500*sign,18)
        incoming.location=vec(120,700*sign,93)
        assert BotStyle().apply(play,0,save) is save
        incoming.location=vec(120,1700*sign,540)
        backup=car("backup",vec(0,-900*sign,18),team=team)
        play.players.append(backup)
        assert BotStyle.has_aerial(play,0,keeper,incoming,320,1150)
        backup.air_state=AirState.InAir
        assert not BotStyle.has_aerial(play,0,keeper,incoming,320,1150)
print("Native saves, last defender, flight, first touch and covered aerial verified on both teams.")

for sign,team in ((1,0),(-1,1)):
    group=[car(str(i),vec(x,y*sign,18),team=team)
           for i,(x,y) in enumerate([(0,1740),(440,1400),(-180,1000)])]
    for member in group:
        member.physics.velocity=vec(0,850*sign)
        member.physics.rotation.yaw=sign*1.5708
    play=Obj(players=group)
    target=Obj(location=vec(0,2010*sign,93),velocity=vec(0,0))
    assert BotStyle.rotation_cover(play,0,target,wanted) is None
    with patch.object(BotStyle,"ground_aim",side_effect=lambda car,x,y,*a,**kw:(x,y)):
        lane=BotStyle.rotation_cover(play,1,target,wanted)
        deep=BotStyle.rotation_cover(play,2,target,wanted)
        assert abs(lane[0]-deep[0])>1000 and sign*(lane[1]-deep[1])>1000
    group[1].physics.velocity=vec(0,-850*sign)
    assert BotStyle.rotation_cover(play,1,target,wanted) is None
print("Mirrored passing lane and back cover verified.")

# Run the complete controller, not just the individual rescue helpers.
from copy import copy
class PlayerViews(list):
    def __getitem__(self, i):
        return copy(super().__getitem__(i))

with patch("rlc_bot_style._profiles", return_value=profile), patch("rlc_bot_style._quick_chat_active", return_value=False):
    for team, sign in ((0,1),(1,-1)):
        bot=car("zen", vec(0,-195*sign,18), team=team)
        bot.physics.rotation.yaw=sign*1.5708
        bot.physics.velocity=vec(0,800*sign)
        live=Obj(location=vec(0,0,156),velocity=vec(0,0,0))
        game=Obj(players=PlayerViews([bot]),balls=[Obj(physics=live)],
                 teams=[Obj(team_index=team,score=1),Obj(team_index=1-team,score=2)],
                 match_info=Obj(frame_num=1000,seconds_elapsed=300,match_phase=MatchPhase.Active,
                                game_time_remaining=0,is_overtime=False))
        assert BotStyle().apply(game,0,wanted).jump
        game.teams[0].score=3
        assert not BotStyle().apply(game,0,wanted).jump
        game.teams[0].score=1
        game.match_info.is_overtime=True
        assert not BotStyle().apply(game,0,wanted).jump
        game.match_info.is_overtime=False
        game.match_info.game_time_remaining=45
        bot.physics.location=vec(0,500*sign,18)
        bot.physics.velocity=vec(0,1500*sign)
        live.location=vec(0,1200*sign,93)
        human=car("human",vec(20,900*sign,18),False,team)
        human.physics.velocity=vec(0,0)
        game.players.append(human)
        assert BotStyle.first_to_ball(game,team,0,1200*sign)==0
        brake=BotStyle().apply(game,0,wanted)
        assert brake.throttle<0 and not brake.boost and brake.steer
        human.physics.location=vec(410,1200*sign,18)
        human.physics.velocity=vec(-1000,0)
        jump=ControllerState(throttle=1,jump=True,boost=True)
        avoid=BotStyle().apply(game,0,jump)
        assert not avoid.jump and not avoid.boost
        human.physics.velocity=vec(1000,0)
        assert BotStyle().apply(game,0,jump) is jump
print("Zero-clock wrapper identity, winning, overtime, human spacing and contested jump passed.")
