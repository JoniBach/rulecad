// The board engine in a browser, where '#pcb' leads (package.json "imports"; @rulecad/pcb everywhere else). The board
// engine routes and draws with Node (its autorouter, its pictures), so a board design is refused in a page, in plain
// words, as the board is first built (design.mjs pcbEngine).
import { needsNode } from './needs-node.mjs';
throw needsNode('a circuit board');
