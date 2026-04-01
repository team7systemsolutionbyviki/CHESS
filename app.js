import { database, ref, set, onValue, update, get } from './firebase.js';

// --- PWA Service Worker Registration ---
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(err => console.error("SW failed:", err));
    });
}

// --- 1. Global State & DOM Nodes ---
const game = new Chess();
const replayGame = new Chess();
let currentReplayStep = -1; // -1 means viewing Live Game
let myColor = null; 
let currentRoom = null;
let gameActive = false;
let whiteTime = 600;
let blackTime = 600;
let timerInterval = null;
let selectedSquare = null; // Used for click-to-move
let pendingMove = null; // Used for promotion modal

const PIECE_IMAGES = {
    'wp': 'https://upload.wikimedia.org/wikipedia/commons/4/45/Chess_plt45.svg',
    'wr': 'https://upload.wikimedia.org/wikipedia/commons/7/72/Chess_rlt45.svg',
    'wn': 'https://upload.wikimedia.org/wikipedia/commons/7/70/Chess_nlt45.svg',
    'wb': 'https://upload.wikimedia.org/wikipedia/commons/b/b1/Chess_blt45.svg',
    'wq': 'https://upload.wikimedia.org/wikipedia/commons/1/15/Chess_qlt45.svg',
    'wk': 'https://upload.wikimedia.org/wikipedia/commons/4/42/Chess_klt45.svg',
    'bp': 'https://upload.wikimedia.org/wikipedia/commons/c/c7/Chess_pdt45.svg',
    'br': 'https://upload.wikimedia.org/wikipedia/commons/f/ff/Chess_rdt45.svg',
    'bn': 'https://upload.wikimedia.org/wikipedia/commons/e/ef/Chess_ndt45.svg',
    'bb': 'https://upload.wikimedia.org/wikipedia/commons/9/98/Chess_bdt45.svg',
    'bq': 'https://upload.wikimedia.org/wikipedia/commons/4/47/Chess_qdt45.svg',
    'bk': 'https://upload.wikimedia.org/wikipedia/commons/f/f0/Chess_kdt45.svg'
};

// Unicode mapping for captured pieces display
const UNICODE_PIECES = {
    'p': '♟', 'r': '♜', 'n': '♞', 'b': '♝', 'q': '♛'
};

const elements = {
    board: document.getElementById('chess-board'),
    roomInput: document.getElementById('room-id'),
    createBtn: document.getElementById('create-room'),
    joinBtn: document.getElementById('join-room'),
    roomStatus: document.getElementById('room-status'),
    historyBox: document.getElementById('move-history'),
    historyContainer: document.getElementById('history-container'),
    overlay: document.getElementById('game-overlay'),
    endgameTitle: document.getElementById('endgame-title'),
    endgameMsg: document.getElementById('endgame-msg'),
    whiteTimer: document.getElementById('white-timer'),
    blackTimer: document.getElementById('black-timer'),
    whiteIndicator: document.getElementById('white-indicator'),
    blackIndicator: document.getElementById('black-indicator'),
    whiteCaptured: document.getElementById('white-captured'),
    blackCaptured: document.getElementById('black-captured'),
    turnLabel: document.getElementById('turn-label'),
    restartBtn: document.getElementById('restart-game'),
    copyBtn: document.getElementById('copy-room-id'),
    promoOverlay: document.getElementById('promotion-overlay'),
    themeToggle: document.getElementById('theme-toggle'),
    dashboardToggle: document.getElementById('dashboard-toggle'),
    dashboardMenu: document.getElementById('dashboard-menu'),
    exitMenuBtn: document.getElementById('exit-btn-menu'),
    replayFirst: document.getElementById('replay-first'),
    replayPrev: document.getElementById('replay-prev'),
    replayNext: document.getElementById('replay-next'),
    replayLast: document.getElementById('replay-last'),
    // Mobile specific
    mobileSidebarToggle: document.getElementById('mobile-sidebar-toggle'),
    mobileThemeToggle: document.getElementById('mobile-theme-toggle'),
    gameSidebar: document.getElementById('game-sidebar'),
    closeSidebarBtn: document.getElementById('close-sidebar-btn')
};

// --- Theme Toggler ---
if (localStorage.getItem('theme') === 'light') {
    document.body.classList.replace('theme-dark', 'theme-light');
}
elements.themeToggle.onclick = () => {
    if (document.body.classList.contains('theme-dark')) {
        document.body.classList.replace('theme-dark', 'theme-light');
        localStorage.setItem('theme', 'light');
    } else {
        document.body.classList.replace('theme-light', 'theme-dark');
        localStorage.setItem('theme', 'dark');
    }
};

// --- Dashboard Menu Logic ---
elements.dashboardToggle.onclick = (e) => {
    e.stopPropagation();
    const isHidden = elements.dashboardMenu.classList.contains('hidden');
    if (isHidden) {
        elements.dashboardMenu.classList.remove('hidden');
    } else {
        elements.dashboardMenu.classList.add('hidden');
    }
};
document.addEventListener('click', (e) => {
    if (elements.dashboardToggle && !elements.dashboardToggle.contains(e.target) && !elements.dashboardMenu.contains(e.target)) {
        elements.dashboardMenu.classList.add('hidden');
    }
    
    // Close mobile side menu if clicked outside
    if (window.innerWidth <= 1024 && elements.gameSidebar.classList.contains('open')) {
        if (!elements.gameSidebar.contains(e.target) && !elements.mobileSidebarToggle.contains(e.target)) {
            elements.gameSidebar.classList.remove('open');
        }
    }
});
elements.exitMenuBtn.onclick = () => {
    window.location.href = window.location.pathname; // Resets cleanly
};

// --- Mobile Navigation ---
elements.mobileSidebarToggle.onclick = () => {
    elements.gameSidebar.classList.add('open');
};
elements.closeSidebarBtn.onclick = () => {
    elements.gameSidebar.classList.remove('open');
};
if (elements.mobileThemeToggle) {
    elements.mobileThemeToggle.onclick = elements.themeToggle.onclick;
}

// --- 2. Board Rendering ---
function renderBoard() {
    elements.board.innerHTML = '';
    const activeGame = currentReplayStep === -1 ? game : replayGame;
    const board = activeGame.board(); // 8x8 array
    const isFlipped = myColor === 'black';

    // Track for captured pieces
    updateCapturedPieces();

    // chess.js board index: 0,0 is a8. 7,7 is h1.
    const files = 'abcdefgh';
    const ranks = '87654321';

    for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
            // If black, invert visual rendering order
            const rowIdx = isFlipped ? 7 - r : r;
            const colIdx = isFlipped ? 7 - c : c;
            
            const squareId = files[colIdx] + ranks[rowIdx];
            const piece = board[rowIdx][colIdx];

            const squareEl = document.createElement('div');
            // alternating colors
            squareEl.className = `square ${(rowIdx + colIdx) % 2 === 0 ? 'light' : 'dark'}`;
            squareEl.dataset.square = squareId;

            // Render Piece
            if (piece) {
                const pieceStr = piece.color + piece.type;
                const pieceImg = document.createElement('div');
                const filterClass = piece.color === 'w' ? 'white-p' : 'black-p';
                pieceImg.className = `piece ${filterClass}`;
                pieceImg.style.backgroundImage = `url('${PIECE_IMAGES[pieceStr]}')`;
                pieceImg.draggable = true;
                pieceImg.dataset.piece = pieceStr;
                
                // Drag Events
                pieceImg.addEventListener('dragstart', handleDragStart);
                pieceImg.addEventListener('dragend', handleDragEnd);
                
                squareEl.appendChild(pieceImg);
            }

            // Highlights
            if (selectedSquare === squareId) squareEl.classList.add('selected');
            
            // Highlight check
            if (piece && piece.type === 'k' && piece.color === activeGame.turn() && activeGame.in_check()) {
                squareEl.classList.add('check');
            }

            // Highlight legal moves if an active live square is selected
            if (selectedSquare && currentReplayStep === -1) {
                const moves = game.moves({ square: selectedSquare, verbose: true });
                if (moves.some(m => m.to === squareId)) {
                    squareEl.classList.add('legal-move');
                    if (piece) squareEl.classList.add('has-piece');
                }
            }

            // Drop/Click events on the square
            squareEl.addEventListener('dragover', handleDragOver);
            squareEl.addEventListener('dragleave', handleDragLeave);
            squareEl.addEventListener('drop', handleDrop);
            squareEl.addEventListener('click', () => handleSquareClick(squareId));

            elements.board.appendChild(squareEl);
        }
    }

    // UI Updates
    elements.turnLabel.textContent = activeGame.turn() === 'w' ? 'White' : 'Black';
    elements.whiteIndicator.classList.toggle('active', activeGame.turn() === 'w');
    elements.blackIndicator.classList.toggle('active', activeGame.turn() === 'b');
    
    renderHistory();
}

function updateCapturedPieces() {
    const history = game.history({ verbose: true });
    let whiteCaps = '';
    let blackCaps = '';
    
    history.forEach(m => {
        if (m.captured) {
            // If white moved and captured, white took a black piece
            if (m.color === 'w') whiteCaps += UNICODE_PIECES[m.captured];
            else blackCaps += UNICODE_PIECES[m.captured];
        }
    });

    elements.whiteCaptured.textContent = whiteCaps;
    elements.blackCaptured.textContent = blackCaps;
}

function renderHistory() {
    const pgnArr = game.history();
    let html = '';
    for (let i = 0; i < pgnArr.length; i += 2) {
        html += `<div class="move-num">${Math.floor(i/2) + 1}.</div>`;
        html += `<div class="move-entry">${pgnArr[i]}</div>`;
        if (pgnArr[i+1]) {
            html += `<div class="move-entry">${pgnArr[i+1]}</div>`;
        } else {
            html += `<div class="move-entry"></div>`; // align grid
        }
    }
    elements.historyBox.innerHTML = html;
    if (elements.historyBox) {
        // Automatically scroll to the bottom of the move history box
        elements.historyBox.scrollTop = elements.historyBox.scrollHeight;
    }
}

// --- Replay Controls Logic ---
function updateReplayBoard() {
    const history = game.history();
    if (currentReplayStep === -1 || currentReplayStep >= history.length) {
        currentReplayStep = -1;
        renderBoard();
        return;
    }
    replayGame.reset();
    for (let i = 0; i < currentReplayStep; i++) {
        replayGame.move(history[i]);
    }
    renderBoard();
}

elements.replayFirst.onclick = () => {
    if (game.history().length === 0) return;
    currentReplayStep = 0;
    updateReplayBoard();
};
elements.replayPrev.onclick = () => {
    if (currentReplayStep === -1) currentReplayStep = game.history().length;
    if (currentReplayStep > 0) currentReplayStep--;
    updateReplayBoard();
};
elements.replayNext.onclick = () => {
    if (currentReplayStep !== -1 && currentReplayStep < game.history().length) {
        currentReplayStep++;
        updateReplayBoard();
    }
};
elements.replayLast.onclick = () => {
    currentReplayStep = -1;
    updateReplayBoard();
};

// --- 3. Interaction Logic ---
let isLocalGame = false;

document.getElementById('game-mode').addEventListener('change', (e) => {
    isLocalGame = e.target.value === 'local';
    if (isLocalGame) {
        elements.roomInput.style.display = 'none';
        elements.joinBtn.style.display = 'none';
        elements.createBtn.textContent = 'Start Local Match';
    } else {
        elements.roomInput.style.display = 'block';
        elements.joinBtn.style.display = 'block';
        elements.createBtn.textContent = 'Create Room';
    }
});

function isMyTurn() {
    if (!gameActive) return false;
    if (currentReplayStep !== -1) return false; // Lock board during replay
    if (isLocalGame) return true; // Both sides playable locally
    return (game.turn() === 'w' && myColor === 'white') || (game.turn() === 'b' && myColor === 'black');
}

function handleSquareClick(squareId) {
    if (!isMyTurn()) return;

    if (selectedSquare) {
        if (selectedSquare === squareId) {
            selectedSquare = null; // deselect
            renderBoard();
            return;
        }
        attemptMove(selectedSquare, squareId);
    } else {
        const piece = game.get(squareId);
        if (piece && piece.color === game.turn()) {
            selectedSquare = squareId;
            renderBoard();
        }
    }
}

function handleDragStart(e) {
    if (!isMyTurn()) { e.preventDefault(); return; }
    
    const squareId = e.target.parentElement.dataset.square;
    const piece = game.get(squareId);
    if (!piece || piece.color !== game.turn()) { e.preventDefault(); return; }

    e.target.classList.add('dragging');
    e.dataTransfer.setData('text/plain', squareId);
    selectedSquare = squareId; // Highlight legal moves while dragging
    renderBoard(); 
}

function handleDragEnd(e) {
    e.target.classList.remove('dragging');
    renderBoard(); // refresh highlights
}

function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drag-over');
}

function handleDragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}

function handleDrop(e) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    
    const from = e.dataTransfer.getData('text/plain');
    if (!from) return;
    
    // Some visual targets might be the piece inside the square
    const toSquare = e.target.closest('.square');
    if (!toSquare) return;
    const to = toSquare.dataset.square;

    attemptMove(from, to);
}

function attemptMove(from, to) {
    const moveInfo = { from, to };
    const moves = game.moves({ verbose: true });
    
    // Check if it's a promotion move
    const isPromotion = moves.some(m => m.from === from && m.to === to && m.flags.includes('p'));

    if (isPromotion) {
        pendingMove = moveInfo;
        elements.promoOverlay.classList.remove('hidden');
        elements.promoOverlay.style.display = 'flex';
        return;
    }

    executeMove(moveInfo);
}

// Handle Promotion Modal
document.querySelectorAll('.promo-btn').forEach(btn => {
    btn.onclick = () => {
        if (!pendingMove) return;
        executeMove({
            from: pendingMove.from,
            to: pendingMove.to,
            promotion: btn.dataset.piece
        });
        pendingMove = null;
        elements.promoOverlay.classList.add('hidden');
        elements.promoOverlay.style.display = 'none';
    };
});

async function executeMove(moveObj) {
    const moveResult = game.move(moveObj);
    
    if (moveResult) {
        selectedSquare = null;
        playSound(moveResult);
        
        // Check endgame state
        let status = 'playing';
        let winReason = null;
        let winner = null;
        if (game.game_over()) {
            status = 'finished';
            winReason = game.in_checkmate() ? 'checkmate' : (game.in_draw() ? 'draw' : 'stalemate');
            winner = game.turn() === 'w' ? 'black' : 'white'; 
        }

        if (isLocalGame) {
            // Local Play Execution
            if (status === 'finished') {
                gameActive = false;
                showEndgameOverlay(winner, winReason);
            }
            if (!timerInterval && gameActive) startTimer();
            renderBoard();
        } else {
            // Push state to Firebase
            const updates = {
                fen: game.fen(),
                pgn: game.pgn(),
                turn: game.turn() === 'w' ? 'white' : 'black',
                whiteTime,
                blackTime
            };
            if (status === 'finished') {
                updates.status = status;
                updates.winReason = winReason;
                updates.winner = winner;
            }
            await update(ref(database, `rooms/${currentRoom}`), updates);
        }
    } else {
        selectedSquare = null; // Invalid move cleanly deselects
        renderBoard();
    }
}

function showEndgameOverlay(winner, reason) {
    elements.overlay.classList.remove('hidden');
    elements.overlay.style.display = 'flex';
    elements.endgameTitle.textContent = reason === 'draw' ? "Game Drawn!" : "Game Over!";
    const reasonStr = `by ${reason}`;
    if (reason === 'draw' || reason === 'stalemate') {
        elements.endgameMsg.textContent = `The game ended in a draw.`;
    } else {
        elements.endgameMsg.textContent = `${(winner||"").toUpperCase()} wins ${reasonStr}!`;
    }
}

function playSound(moveObj) {
    const id = (moveObj.captured) ? 'sound-capture' : 'sound-move';
    const sound = document.getElementById(id);
    if(sound) {
        sound.currentTime = 0;
        sound.play().catch(() => {});
    }
}

// --- 4. Timer Management ---
function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        if (!gameActive) return;
        
        if (game.turn() === 'w') whiteTime--;
        else blackTime--;

        updateTimerDisplay();
        
        if (whiteTime <= 0 || blackTime <= 0) {
            handleTimeOut();
        }
    }, 1000);
}

function updateTimerDisplay() {
    const format = (t) => `${Math.max(0, Math.floor(t / 60))}:${Math.max(0, t % 60).toString().padStart(2, '0')}`;
    elements.whiteTimer.textContent = format(whiteTime);
    elements.blackTimer.textContent = format(blackTime);
}

function handleTimeOut() {
    gameActive = false;
    clearInterval(timerInterval);
    const winner = whiteTime <= 0 ? 'black' : 'white';
    
    if (isLocalGame) {
        showEndgameOverlay(winner, 'timeout');
    } else if (myColor) {
        // First client to notice reports the timeout
        update(ref(database, `rooms/${currentRoom}`), {
            status: 'finished',
            winner: winner,
            winReason: 'timeout'
        });
    }
}

// --- 5. Firebase Sync & Setup ---
elements.createBtn.onclick = async () => {
    try {
        const initialTime = parseInt(document.getElementById('game-time').value);
        game.reset();

        if (isLocalGame) {
            gameActive = true;
            whiteTime = initialTime;
            blackTime = initialTime;
            updateTimerDisplay();
            document.getElementById('white-name').textContent = 'White (Local)';
            document.getElementById('black-name').textContent = 'Black (Local)';
            
            elements.roomInput.disabled = true;
            elements.createBtn.disabled = true;
            elements.joinBtn.disabled = true;
            elements.restartBtn.disabled = false;
            
            renderBoard();
            return;
        }

        const id = elements.roomInput.value || Math.random().toString(36).substr(2, 6).toUpperCase();
        currentRoom = id;
        myColor = 'white';

        const roomData = {
            players: { white: 'User1' },
            fen: game.fen(),
            pgn: '',
            turn: 'white',
            status: 'waiting',
            initialTime: initialTime,
            whiteTime: initialTime,
            blackTime: initialTime
        };

        await set(ref(database, `rooms/${id}`), roomData);
        window.location.hash = id;
        listenToRoom(id);
        updateUIAfterJoin(id);
    } catch (e) {
        console.error(e);
        alert("Failed to create room.");
    }
};

elements.joinBtn.onclick = async () => {
    try {
        const id = elements.roomInput.value;
        if (!id) return alert("Enter Room ID");

        const snapshot = await get(ref(database, `rooms/${id}`));
        if (!snapshot.exists()) return alert("Room not found");
        const data = snapshot.val();
        
        currentRoom = id;
        // Assign color
        if (!data.players.black) {
            myColor = 'black';
            await set(ref(database, `rooms/${id}/players/black`), 'User2');
            await update(ref(database, `rooms/${id}`), { status: 'playing' });
        } else {
            // Rejoining or Spectating
            myColor = 'white'; // simplified fallback
        }
        
        window.location.hash = id;
        listenToRoom(id);
        updateUIAfterJoin(id);
    } catch (e) {
        console.error(e);
        alert("Join failed.");
    }
};

function listenToRoom(id) {
    onValue(ref(database, `rooms/${id}`), (snapshot) => {
        const data = snapshot.val();
        if (!data) return;

        // Sync local game state safely. PGN retains history, FEN does not.
        if (data.pgn) {
            // Load PGN if it has changed
            if (game.pgn() !== data.pgn) game.load_pgn(data.pgn);
        } else if (data.fen && data.fen !== game.fen()) {
            game.load(data.fen);
        }

        whiteTime = data.whiteTime || data.initialTime || 600;
        blackTime = data.blackTime || data.initialTime || 600;
        updateTimerDisplay();

        gameActive = data.status === 'playing';

        // Manage endgame UI
        if (data.status === 'finished') {
            gameActive = false;
            elements.overlay.classList.remove('hidden');
            elements.overlay.style.display = 'flex';
            elements.endgameTitle.textContent = data.winReason === 'draw' ? "Game Drawn!" : "Game Over!";
            const reasonStr = `by ${data.winReason}`;
            if (data.winReason === 'draw' || data.winReason === 'stalemate') {
                elements.endgameMsg.textContent = `The game ended in a draw.`;
            } else {
                elements.endgameMsg.textContent = `${(data.winner||"").toUpperCase()} wins ${reasonStr}!`;
            }
        } else {
            elements.overlay.classList.add('hidden');
            elements.overlay.style.display = 'none';
        }

        // Manage Names
        document.getElementById('white-name').textContent = `White: ${data.players?.white || 'Waiting...'}`;
        document.getElementById('black-name').textContent = `Black: ${data.players?.black || 'Waiting...'}`;

        // Timer Sync
        if (gameActive && !timerInterval) {
            startTimer();
        } else if (!gameActive && timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }

        renderBoard();
    });
}

function updateUIAfterJoin(id) {
    elements.roomInput.disabled = true;
    elements.createBtn.disabled = true;
    elements.joinBtn.disabled = true;
    elements.copyBtn.disabled = false;
    elements.restartBtn.disabled = false;
    
    elements.copyBtn.onclick = () => {
        navigator.clipboard.writeText(id);
        alert("Copied: " + id);
    };
}

// --- 6. End/Restart Controls ---
document.getElementById('rematch-btn').onclick = async () => {
    if (!currentRoom) return;
    elements.overlay.style.display = 'none';
    elements.restartBtn.click();
};

document.getElementById('review-game-btn').onclick = () => {
    elements.overlay.classList.add('hidden');
    elements.overlay.style.display = 'none';
};

document.getElementById('exit-btn').onclick = () => {
    window.location.href = window.location.pathname; // Hard reset
};

elements.restartBtn.onclick = async () => {
    if (isLocalGame) {
        if (gameActive) {
            // Local Resign
            gameActive = false;
            clearInterval(timerInterval);
            const loser = game.turn() === 'w' ? 'white' : 'black';
            const winner = loser === 'white' ? 'black' : 'white';
            showEndgameOverlay(winner, 'resignation');
        } else {
            // Local Restart match
            elements.overlay.style.display = 'none';
            elements.overlay.classList.add('hidden');
            const initialTime = parseInt(document.getElementById('game-time').value);
            game.reset();
            gameActive = true;
            whiteTime = initialTime;
            blackTime = initialTime;
            if (timerInterval) clearInterval(timerInterval);
            updateTimerDisplay();
            renderBoard();
        }
        return;
    }

    if (!currentRoom) return;

    if (gameActive) {
        // Online Resign
        const winner = myColor === 'white' ? 'black' : 'white';
        await update(ref(database, `rooms/${currentRoom}`), {
            status: 'finished',
            winner: winner,
            winReason: 'resignation'
        });
    } else {
        // Online Restart Room
        const snapshot = await get(ref(database, `rooms/${currentRoom}`));
        const data = snapshot.val();
        const initialTime = data.initialTime || 600;

        game.reset();

        await update(ref(database, `rooms/${currentRoom}`), {
            fen: game.fen(),
            pgn: '',
            turn: 'white',
            status: 'playing',
            whiteTime: initialTime,
            blackTime: initialTime,
            winReason: null,
            winner: null
        });
    }
};

// --- Initialization ---
async function autoJoinFromHash() {
    const hash = window.location.hash.substring(1);
    if (hash && hash.length > 2) {
        elements.roomInput.value = hash;
        currentRoom = hash;
        
        try {
            const snapshot = await get(ref(database, `rooms/${hash}`));
            if (snapshot.exists()) {
                const data = snapshot.val();
                // Persist color intuitively based on slots
                if (data.players?.black && !data.players?.white) myColor = 'black'; 
                else myColor = 'white'; 
                
                listenToRoom(hash);
                updateUIAfterJoin(hash);
            }
        } catch(e) {}
    }
}

game.reset();
renderBoard();
autoJoinFromHash();
console.log("Grandmaster Chess Engine Active.");
