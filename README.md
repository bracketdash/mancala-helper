# Mancala Helper

1. Go here: https://bracketdash.github.io/mancala-helper/
2. Play the game as normal: tap one of your pits to sow its stones. Bottom goes first, from the row nearest you, and its store is the big pit on the right. The line above the board says whose turn it is. The stones go down one pit at a time, so you can follow where they land and what they take; the pits sown on the last turn stay yellow. The arrow at the top right switches between normal and fast animations. (If your device is set to reduce motion, the numbers just change.) Tap the arrows above the board to turn it around, for someone sitting on the other side. The names follow the screen, so the player who goes first is then Top.
3. See the best next move highlighted, and whether it gives you another turn or captures stones.
4. When a side runs out, the rest of the stones go to their stores and the line above the board says who won.
5. To match a game already in progress, tap Edit board, tap a pit or store and set its stones with − and +, then tap Done. Switch whose turn it is at any time and undo moves (on a phone, with the arrow beside whose turn it is).
6. Or play against MinnieMax: the control bar has a row for each player: P1 for Bottom (who moves first) and P2 for Top. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. A move that ends in your store earns another turn, so it can see a run of turns being chained together. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Beyond that it judges a board by how far ahead each player's store is.

A board set by hand holds up to 72 stones (six to a pit, the biggest usual start). If one row is left empty, the game is over and the other row's stones go to their store, just as at the end of a game.

## Built with

[MinnieMax](https://bracketdash.github.io/minnie-max/) does the thinking and draws the control bar, and [Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the stone stepper, the help window and the light / dark / system switch. Playset's utils plugin remembers which way up you like the board. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `mancala.js` (the rules and scoring) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/rules.test.js` checks that the last turn's pits are found in random games, and that the steps shown while sowing drop one stone at a time and end on the right board. It also checks sowing, captures, extra turns and the end of the game in `mancala.js`, saved steps, and setting a board by hand. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
