# The town map

A hand-inked, living isometric map of the six places the stall can stand at, made with the inkcity engine (MIT).
`dev.html` is the plain map; `game.html` adds the game's labels and messages (`src/95_chai_ui.js`).
Build the page the town screen shows with:

    python3 <inkcity skill>/scripts/build.py town-src/game.html public/town/index.html
