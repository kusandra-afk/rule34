/**
 * Пиксель-арт спрайты человечков. Каждый персонаж — сетка 12×16:
 * 14 строк тела + 2 строки ног (два кадра шага). Рисуются на canvas без сети и без innerHTML.
 */

export type WalkerKind = 'santa' | 'maiden' | 'snowman' | 'elf' | 'penguin' | 'kid' | 'cat';

export const SPRITE_W = 12;
export const SPRITE_H = 16;

const PALETTE: Record<string, string> = {
    R: '#d8343b',
    W: '#f4f8ff',
    S: '#f2c9a0',
    K: '#1c1e26',
    B: '#4aa3ff',
    b: '#b8e3ff',
    G: '#30a46c',
    Y: '#f5c451',
    O: '#ff8a3d',
    N: '#7a4a2a',
    P: '#ff7aa8',
    E: '#8a90a0',
    e: '#555a68',
};

export interface WalkerSpriteDef {
    body: readonly string[];
    legs: readonly [readonly string[], readonly string[]];
}

const WALKER_SPRITES: Record<WalkerKind, WalkerSpriteDef> = {
    santa: {
        body: [
            '.....RRR....',
            '....RRRRR.W.',
            '...RRRRRRRW.',
            '...WWWWWWW..',
            '...SSKSSKS..',
            '...SSSSSPS..',
            '...WWWWWWW..',
            '....WWWWW...',
            '..NRRRWRRR..',
            '.NNRRRWRRRS.',
            '.NNKKKYKKK..',
            '.NNRRRWRRR..',
            '..NRRRRRRR..',
            '...WWWWWWW..',
        ],
        legs: [
            ['...KK...KK..', '..KKK...KKK.'],
            ['....KK.KK...', '...KKK.KKK..'],
        ],
    },
    maiden: {
        body: [
            '....bbbbb...',
            '...bWWWWWb..',
            '...WWWWWWW..',
            '..YSSKSSKS..',
            '..YSSSSSSS..',
            '..Y.SSSSS...',
            '..Y.BBBBB...',
            '...BBBWBBB..',
            '..SBBBWBBBS.',
            '...BBBWBBB..',
            '...BBBWBBB..',
            '..BBBBWBBBB.',
            '..BBBBWBBBB.',
            '..WWWWWWWWW.',
        ],
        legs: [
            ['...WW...WW..', '...WW...WW..'],
            ['....WW.WW...', '....WW.WW...'],
        ],
    },
    snowman: {
        body: [
            '....KKKK....',
            '....KKKK....',
            '...KKKKKK...',
            '....WWWW....',
            '...WKWWKW...',
            '...WWWOOO...',
            '...WWWWWW...',
            '..RRRRRRR...',
            '.NWWWWWWWN..',
            'N.WWWKWWW.N.',
            '..WWWWWWWW..',
            '..WWWKWWWW..',
            '.WWWWWWWWWW.',
            '.WWWWKWWWWW.',
        ],
        legs: [
            ['.WWWWWWWWWW.', '..WWWWWWWW..'],
            ['.WWWWWWWWWW.', '..WWWWWWWW..'],
        ],
    },
    elf: {
        body: [
            '.....GG.....',
            '....GGGG.Y..',
            '...GGGGGG...',
            '...RRRRRRR..',
            '..SSSKSSKS..',
            '...SSSSSSS..',
            '....SSSSS...',
            '...GGGGGG...',
            '..GGGGGGRYR.',
            '..GGGGGSRYR.',
            '..KKYKKKYYY.',
            '..GGGGGGRYR.',
            '...GGGGG....',
            '...GGGGG....',
        ],
        legs: [
            ['...RR..RR...', '..GGG..GGG..'],
            ['....RR.RR...', '...GGG.GGG..'],
        ],
    },
    penguin: {
        body: [
            '............',
            '....KKKKK...',
            '...KKKKKKK..',
            '...KKWKWKK..',
            '...KKWWWOOO.',
            '...KKWWWWK..',
            '..RRRRRRRR..',
            '..KKWWWWWKK.',
            '.KKKWWWWWKK.',
            '.KKKWWWWWKK.',
            '.KKKWWWWWKK.',
            '..KKWWWWWK..',
            '..KKWWWWWK..',
            '...KWWWWK...',
        ],
        legs: [
            ['...OO..OO...', '..EEE..EEE..'],
            ['....OO.OO...', '...EEE.EEE..'],
        ],
    },
    kid: {
        body: [
            '......P.....',
            '....BBBBB...',
            '...BBBBBBB..',
            '...WWWWWWW..',
            '...SSKSSKS..',
            '...SSSSSSS..',
            '....SSSSS...',
            '...PPPPPPP..',
            '..YYYYYYYY..',
            '.SYYYYYYYYS.',
            '..YYYYYYYY..',
            '..YYYYYYYY..',
            '..YYYYYYYY..',
            '...eeeeee...',
        ],
        legs: [
            ['...ee..ee...', '..NNN..NNN..'],
            ['....ee.ee...', '...NNN.NNN..'],
        ],
    },
    cat: {
        body: [
            '............',
            '............',
            '............',
            '............',
            '............',
            '.......O..O.',
            '.......OOOO.',
            'O......OKOK.',
            'O......OOOP.',
            'O.....RRRR..',
            '.OOOOOORR...',
            '.OOOOOOOO...',
            '.OOOOOOOO...',
            '.OOOOOOOO...',
        ],
        legs: [
            ['.O.O...O.O..', '.O.O...O.O..'],
            ['..OO....OO..', '.O..O..O..O.'],
        ],
    },
};

const TREE_SPRITE: readonly string[] = [
    '.....YY.....',
    '.....YY.....',
    '.....GG.....',
    '....GGGG....',
    '...GGRGGG...',
    '....GGGG....',
    '...GGGGGG...',
    '..GGGGYGGG..',
    '...GGGGGG...',
    '..GGGGGGGG..',
    '.GGRGGGGGGG.',
    '..GGGGGGGG..',
    '.GGGGGGBGGG.',
    'GGGGGGGGGGGG',
    '.....NN.....',
    '.....NN.....',
];

export const WALKER_KINDS = Object.keys(WALKER_SPRITES) as WalkerKind[];

function spriteRows(kind: WalkerKind, frame: 0 | 1): string[] {
    const def = WALKER_SPRITES[kind];
    return [...def.body, ...def.legs[frame]];
}

function paintRows(rows: readonly string[]): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_W;
    canvas.height = rows.length;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x += 1) {
            const color = PALETTE[row[x]];
            if (!color) continue;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, 1, 1);
        }
    });
    return canvas;
}

export interface WalkerAtlas {
    frames: Record<WalkerKind, [HTMLCanvasElement, HTMLCanvasElement]>;
    noselessSnowman: HTMLCanvasElement;
    tree: HTMLCanvasElement;
}

export function buildWalkerAtlas(): WalkerAtlas {
    const frames = {} as WalkerAtlas['frames'];
    for (const kind of WALKER_KINDS) {
        frames[kind] = [paintRows(spriteRows(kind, 0)), paintRows(spriteRows(kind, 1))];
    }
    const noseless = spriteRows('snowman', 0).map((row) => row.replace(/O/g, 'W'));
    return { frames, noselessSnowman: paintRows(noseless), tree: paintRows(TREE_SPRITE) };
}
