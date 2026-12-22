"""Install the Quick Chat tactic hook without discarding unrelated Hub changes."""
import argparse
from hashlib import sha256
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("rlbot", type=Path)
parser.add_argument("--restore", action="store_true")
args = parser.parse_args()
source = args.rlbot / "career_tactics.py"
root = Path(__file__).resolve().parent
backup = root / "backup" / "career_tactics.quick-chat.original.py"
old_patch = "60ea0d5d9ca0c32143832ddaadf50813e804dca7905fbf123b876a964e245e1a"
original_hash = "77a2a26123ef23c78484b917ffeda0bbb9259cadce71c3c4c33738aa7a6fa1ee"
marker = b"# RLC Quick Chat v2"

def clean_hash(data):
    return sha256(data.replace(b"\r\n", b"\n")).hexdigest()

def replace_file(target, data):
    temporary = target.with_suffix(".rlc-quick-chat.tmp")
    temporary.write_bytes(data)
    temporary.replace(target)

data = source.read_bytes()
if sha256(data).hexdigest() == old_patch:
    if not backup.exists() or clean_hash(backup.read_bytes()) != original_hash:
        raise SystemExit("Quick Chat: legacy patch requires its original backup.")
    data = backup.read_bytes()

newline = b"\r\n" if b"\r\n" in data else b"\n"
before = newline.join([
    b"        if not keepers or not packet.balls or self.index >= len(packet.players):",
    b"            self.pad = None",
    b"            return None",
])
after = newline.join([
    b"        if not packet.balls or self.index >= len(packet.players):",
    b"            self.pad = None",
    b"            return None",
    b"        # RLC Quick Chat v2",
    b"        me = packet.players[self.index]",
    b"        if me.demolished_timeout <= 0 and me.air_state == AirState.OnGround:",
    b"            from rlc_quick_chat import quick_role",
    b"            handled, controls = quick_role(self, packet, me)",
    b"            if handled:",
    b"                return controls",
    b"        if not keepers:",
    b"            self.pad = None",
    b"            return None",
])
original = data.replace(after, before, 1) if marker in data else data
# Match complete method snippets so Hub updates outside the hook stay intact.
hold_anchor = newline.join([
    b"        if self.kickoff_calls and self.index < len(packet.players) and packet.balls:",
    b"            called = self.kick_hold(packet)",
])
hold_hook = newline.join([
    b"        # RLC Quick Chat v3",
    b"        if self.team == 0 and packet.balls and 0 <= self.index < len(packet.players):",
    b"            from rlc_quick_chat import quick_role",
    b"            me = packet.players[self.index]",
    b"            if me.demolished_timeout <= 0 and me.air_state == AirState.OnGround:",
    b"                handled, controls = quick_role(self, packet, me)",
    b"                if handled:",
    b"                    return controls",
    b"",
])
choice_anchor = b'        self.kick_pressed = self.read_kick_call() or self.kick_pressed'
choice_hook = newline.join([
    b'        from rlc_quick_chat import custom_kickoff',
    b'        plan = custom_kickoff(self)',
    b'        if plan is not None:',
    b'            return plan["base"]',
    b'',
])
setting_anchor = newline.join([
    b'        tune = getattr(self, "kick_tune", None) or {}',
    b'        return tune.get(name, default)',
])
setting_hook = newline.join([
    b'        from rlc_quick_chat import custom_kickoff',
    b'        plan = custom_kickoff(self) if name in ("second", "third") else None',
    b'        if plan is not None and name in plan:',
    b'            return plan[name]',
    b'',
])
position_anchor = newline.join([
    b'        job = self.kick_job(call)',
    b'        if job == "up":',
])
position_hook = newline.join([
    b'        from rlc_quick_chat import kickoff_position',
    b'        spot = kickoff_position(self)',
    b'        if spot is not None:',
    b'            return self.kick_drive(me, spot, look)',
    b'',
])
layout_anchor = b'        if self.index not in team:'
layout_hook = newline.join([
    b'        from rlc_quick_chat import kickoff_formation',
    b'        self.rlc_kick_formation = kickoff_formation(packet, team, ball)',
    b'',
])
order_anchor = b'        self.kick_role = min(order.index(self.index), 2)'
order_hook = newline.join([
    b'        from rlc_quick_chat import capture_kickoff_order',
    b'        capture_kickoff_order(self, packet, order, ball)',
    b'',
])
poll_anchor = b'            self.kick_call = self.kick_choice()'
poll_hook = newline.join([
    b'',
    b'            from rlc_quick_chat import apply_kickoff_taker',
    b'            apply_kickoff_taker(self, packet)',
])
sequence_anchor = b"            called = self.kick_hold(packet)"
sequence_hook = newline.join([
    b"            from rlc_quick_chat import kickoff_sequence",
    b"            scripted = kickoff_sequence(self, packet)",
    b"            if scripted is not None:",
    b"                return scripted",
    b"",
])
original = original.replace(poll_anchor + poll_hook, poll_anchor, 1)
original = original.replace(layout_hook + layout_anchor, layout_anchor, 1)
patches = [(hold_anchor, hold_hook), (choice_anchor, choice_hook),
           (setting_anchor, setting_hook), (position_anchor, position_hook), (order_anchor, order_hook), (sequence_anchor, sequence_hook)]
for anchor, hook in reversed(patches):
    original = original.replace(hook + anchor, anchor, 1)
setting_v4 = setting_hook.replace(b'("second", "third")', b'("second", "third", "delay", "cheat_y")')
original = original.replace(setting_v4 + setting_anchor, setting_anchor, 1)
patches[2] = (setting_anchor, setting_v4)
# Kickoff overrides depend on several methods, ordinary orders only on the
# packet hook. Never inject part of a kickoff sequence on a different Hub.
missing = [name for name, (anchor, _) in zip(
    ('packet','choice','settings','position','order','sequence'),patches)
    if original.count(anchor) != 1]
if original.count(poll_anchor) != 1:
    missing.append('poll')
if missing:
    import sys
    detail = ', '.join(missing) + ' / sha256=' + clean_hash(original)
    if 'packet' in missing or b'AirState' not in original or b'from rlc_quick_chat import' in original:
        raise SystemExit('Quick Chat: incompatible Hub tactics (' + detail + '). Check RL Career Hub 0.2.0-beta.38. File unchanged.')
    print('Quick Chat: basic orders only, custom kickoffs unavailable (' + detail + ')',file=sys.stderr)
    patches = patches[:1]
    patched = original
else:
    patched = original.replace(poll_anchor, poll_anchor + poll_hook, 1)
for anchor, hook in patches:
    patched = patched.replace(anchor, hook + anchor, 1)
compile(patched, str(source), "exec")
if args.restore:
    if data != original:
        replace_file(source, original)
else:
    helper = (root / "src" / "rlc_quick_chat.py").read_bytes()
    compile(helper, "rlc_quick_chat.py", "exec")
    replace_file(args.rlbot / "rlc_quick_chat.py", helper)
    if data != patched:
        replace_file(source, patched)
