# Life

A personal gym and life tracker that runs in the browser and installs to a phone's home screen.

- 4-day push and pull plan with sets, rep ranges, rest timers and form cues
- Progressive overload: each exercise shows the weight and reps to hit next, going up when every set reaches the top of the range
- Workout log, cardio, history, personal records and progress charts
- Bodyweight goal with checkpoint dates and pace guide lines

All data stays in the browser on the device (localStorage). Use Settings > Export backup to save a copy.

## Install on iPhone
1. Open the site in Safari.
2. Tap Share, then Add to Home Screen.

## Investing
The Invest tab shows a portfolio with day and open P&L in CAD, a factor risk model (beta, style and sector tilts, risk by position, hedges, return attribution), and a page per position with price history, earnings dates, news and your thesis notes. An Events tab makes a calendar file of upcoming earnings and events you add.

- Positions, cash, theses and events are stored on the phone only and go into the Export backup. Nothing about holdings is in this repository.
- Prices come from free API keys you paste in Setup: Twelve Data (daily history, USD/CAD) and Finnhub (live quotes, company news, earnings dates). Keys stay on the phone and are not in the backup.
- Import positions from a Questrade CSV export or any CSV with symbol and quantity columns. Try the demo book to see it with made-up prices.

## Habits
The Habits tab has daily check-offs with streaks, a month calendar and per-habit stats. Add, rename, reorder or remove habits and pick the days each one counts; days left off don't break a streak. You can fill in past days. Gym days show alongside from the workout log. Habits are stored on the phone and go into the Export backup.
Habits can be a check-off or a number you type (hours of sleep, steps, minutes). Number habits have a goal: the day is green when you hit it, yellow when you reach 80% of it (change this per habit in Edit) and red below that, both on the Today screen and in the month calendar.
