# Match briefing and scoring controls

The practice scorer now uses grouped bat-run, extras and dismissal controls. Record
byes, leg byes, multi-run wides, a no-ball with four bat runs, or a striker run-out.
A free hit disables the bowled control; permitted run-outs remain available. The
shared cricket engine is authoritative and validates every accepted delivery.
The match briefing reads balls and wickets remaining, chase target and required rate
from the current scorecard. It distinguishes starting the next innings from confirming
the result. A separate extras exercise records actual bye and leg-bye evidence;
undoing the only relevant delivery removes completion. No model calls are made.
This is still a bounded two-over practice format, not full scoring parity.
