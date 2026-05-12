// Lobby Elements
const lobbyContainer = document.getElementById('lobby-container');
const gameContainer = document.getElementById('game-container');
const btnPlayComputer = document.getElementById('btn-play-computer');
const btnPlayOnline = document.getElementById('btn-play-online');
const onlineOptions = document.getElementById('online-options');
const myRoomCodeEl = document.getElementById('my-room-code');
const btnCopyCode = document.getElementById('btn-copy-code');
const friendRoomCodeInput = document.getElementById('friend-room-code');
const btnJoinRoom = document.getElementById('btn-join-room');
const btnBackLobby = document.getElementById('btn-back-lobby');
const connectionStatus = document.getElementById('connection-status');

// Chat Elements
const chatContainer = document.getElementById('chat-container');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSendBtn = document.getElementById('chat-send-btn');

// PeerJS Variables
let peer = null;
let conn = null;
let isHost = true;
let gameMode = 'computer'; // 'computer' or 'online'

// Game Elements
const playerHandEl = document.getElementById('player-hand');
const opponentHandEl = document.getElementById('opponent-hand');
const boardEl = document.getElementById('board');
const drawBtn = document.getElementById('draw-btn');
const passBtn = document.getElementById('pass-btn');
const startBtn = document.getElementById('start-btn');
const statusMessage = document.getElementById('status-message');
const computerCountEl = document.getElementById('computer-count');
const playerCountEl = document.getElementById('player-count');
const boneyardCountEl = document.getElementById('boneyard-count');

const modal = document.getElementById('game-over-modal');
const modalMessage = document.getElementById('modal-message');
const modalCloseBtn = document.getElementById('modal-close-btn');

// Game State
let boneyard = [];
let playerHand = [];
let opponentHand = []; 
let boardEnds = { left: null, right: null };
let isMyTurn = false;
let gameActive = false;

// --- LOBBY LOGIC ---

btnPlayComputer.onclick = () => {
    gameMode = 'computer';
    lobbyContainer.classList.add('hidden');
    gameContainer.classList.remove('hidden');
    startBtn.classList.remove('hidden');
    document.querySelector('.score-board .score:first-child').innerHTML = 'الكمبيوتر (القطع: <span id="computer-count">0</span>)';
    initGame();
};

btnPlayOnline.onclick = () => {
    onlineOptions.classList.remove('hidden');
    btnPlayOnline.classList.add('hidden');
    btnPlayComputer.classList.add('hidden');
    initPeer();
};

btnBackLobby.onclick = () => {
    onlineOptions.classList.add('hidden');
    btnPlayOnline.classList.remove('hidden');
    btnPlayComputer.classList.remove('hidden');
    if (peer) {
        peer.destroy();
        peer = null;
    }
};

btnCopyCode.onclick = () => {
    navigator.clipboard.writeText(myRoomCodeEl.textContent);
    const originalText = btnCopyCode.textContent;
    btnCopyCode.textContent = 'تم النسخ!';
    setTimeout(() => btnCopyCode.textContent = originalText, 2000);
};

btnJoinRoom.onclick = () => {
    const friendId = friendRoomCodeInput.value.trim();
    if (!friendId) return;
    
    if (!peer) initPeer();
    
    connectionStatus.textContent = "جارِ الاتصال...";
    connectionStatus.style.color = "#f59e0b";
    
    conn = peer.connect(friendId);
    conn.on('open', () => {
        setupConnection();
        isHost = false;
        gameMode = 'online';
        connectionStatus.textContent = "تم الاتصال بنجاح! في انتظار المضيف لبدء اللعبة...";
        connectionStatus.style.color = "#34d399";
        chatContainer.classList.remove('hidden');
    });
    conn.on('error', (err) => {
        connectionStatus.textContent = "فشل الاتصال: " + err.message;
        connectionStatus.style.color = "#ef4444";
    });
};

function initPeer() {
    peer = new Peer();
    peer.on('open', (id) => {
        myRoomCodeEl.textContent = id;
        btnCopyCode.classList.remove('hidden');
    });
    
    peer.on('connection', (connection) => {
        conn = connection;
        setupConnection();
        isHost = true;
        gameMode = 'online';
        
        lobbyContainer.classList.add('hidden');
        gameContainer.classList.remove('hidden');
        chatContainer.classList.remove('hidden');
        startBtn.classList.remove('hidden'); // Host can click "New Game" anytime
        document.querySelector('.score-board .score:first-child').innerHTML = 'الخصم (القطع: <span id="computer-count">0</span>)';
        initGame(); // Auto start first game
    });
}

function setupConnection() {
    conn.on('data', (data) => {
        handleNetworkData(data);
    });
    conn.on('close', () => {
        alert('انقطع الاتصال بالخصم!');
        location.reload();
    });
}

function handleNetworkData(data) {
    switch (data.type) {
        case 'INIT_GAME':
            // Guest receives initial state
            lobbyContainer.classList.add('hidden');
            gameContainer.classList.remove('hidden');
            startBtn.classList.add('hidden'); // Guest cannot start new games
            document.querySelector('.score-board .score:first-child').innerHTML = 'الخصم (القطع: <span id="computer-count">0</span>)';
            
            boneyard = data.boneyard;
            playerHand = data.guestHand;
            opponentHand = data.hostHand;
            boardEnds = { left: null, right: null };
            boardEl.innerHTML = '';
            gameActive = true;
            isMyTurn = !data.hostStarts;
            
            if (isMyTurn) {
                setStatus("دورك...");
            } else {
                setStatus("دور الخصم...");
            }
            updateUI();
            break;
            
        case 'PLAY_DOMINO':
            receivePlayDomino(data.domino, data.side);
            break;
            
        case 'DRAW':
            const drawn = boneyard.pop();
            opponentHand.push(drawn);
            setStatus("الخصم يسحب حجر...");
            updateUI();
            break;
            
        case 'PASS':
            setStatus("الخصم يمرر الدور...");
            setTimeout(() => {
                isMyTurn = true;
                setStatus("دورك...");
                updateUI();
                if (getValidMoves(playerHand).length === 0 && boneyard.length === 0) {
                    checkBlockedGame();
                }
            }, 1500);
            break;
            
        case 'CHAT':
            appendChatMessage(data.message, 'them');
            break;
    }
}

// --- GAME LOGIC ---

function initGame() {
    if (gameMode === 'online' && !isHost) return; 
    
    boneyard = generateDominoes();
    shuffle(boneyard);
    
    playerHand = boneyard.splice(0, 7);
    opponentHand = boneyard.splice(0, 7);
    
    boardEnds = { left: null, right: null };
    boardEl.innerHTML = '';
    
    gameActive = true;
    
    let playerHighestDouble = findHighestDouble(playerHand);
    let opponentHighestDouble = findHighestDouble(opponentHand);
    
    let hostStarts = true;
    if (playerHighestDouble >= opponentHighestDouble && playerHighestDouble !== -1) {
        isMyTurn = true;
        setStatus("دورك: العب أعلى حجر مزدوج");
        hostStarts = true;
    } else if (opponentHighestDouble > playerHighestDouble) {
        isMyTurn = false;
        setStatus(gameMode === 'online' ? "دور الخصم..." : "دور الكمبيوتر...");
        hostStarts = false;
        if (gameMode === 'computer') {
            setTimeout(computerPlayInitial, 1500);
        }
    } else {
        isMyTurn = true;
        setStatus("دورك: ابدأ اللعب بأي حجر");
        hostStarts = true;
    }
    
    if (gameMode === 'online' && isHost) {
        conn.send({
            type: 'INIT_GAME',
            boneyard: boneyard,
            guestHand: opponentHand,
            hostHand: playerHand,
            hostStarts: hostStarts
        });
    }
    
    updateUI();
}

function generateDominoes() {
    let dominoes = [];
    for (let i = 0; i <= 6; i++) {
        for (let j = i; j <= 6; j++) {
            dominoes.push({ left: i, right: j, id: `${i}-${j}` });
        }
    }
    return dominoes;
}

function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function findHighestDouble(hand) {
    let highest = -1;
    for (let d of hand) {
        if (d.left === d.right && d.left > highest) {
            highest = d.left;
        }
    }
    return highest;
}

function setStatus(msg) {
    statusMessage.textContent = msg;
}

function updateUI() {
    // Update dynamically acquired elements in case they were regenerated
    const pCount = document.getElementById('player-count');
    const cCount = document.getElementById('computer-count');
    
    if (pCount) pCount.textContent = playerHand.length;
    if (cCount) cCount.textContent = opponentHand.length;
    boneyardCountEl.textContent = boneyard.length;
    
    renderPlayerHand();
    renderOpponentHand();
    checkButtons();
}

// Rendering
function createDominoHalf(val) {
    const half = document.createElement('div');
    half.className = 'domino-half';
    for (let i = 1; i <= val; i++) {
        const dot = document.createElement('div');
        dot.className = `dot dot-${val}-${i}`;
        half.appendChild(dot);
    }
    return half;
}

function createDominoElement(domino, state = 'player') { 
    const el = document.createElement('div');
    el.className = 'domino';
    
    if (state === 'hidden') {
        el.classList.add('hidden-domino');
        return el;
    }
    
    const isDouble = domino.left === domino.right;
    
    if (state === 'board') {
        el.classList.add('on-board');
        if (!isDouble) el.classList.add('horizontal');
    }
    
    el.dataset.id = domino.id;
    
    const half1 = createDominoHalf(domino.left);
    const divider = document.createElement('div');
    divider.className = 'divider';
    const half2 = createDominoHalf(domino.right);
    
    el.appendChild(half1);
    el.appendChild(divider);
    el.appendChild(half2);
    
    return el;
}

function renderPlayerHand() {
    playerHandEl.innerHTML = '';
    
    const validMoves = getValidMoves(playerHand);
    
    playerHand.forEach(domino => {
        const el = createDominoElement(domino, 'player');
        
        if (isMyTurn && gameActive) {
            const isValid = validMoves.some(m => m.domino.id === domino.id);
            if (isValid || boardEnds.left === null) {
                el.classList.add('playable');
                el.onclick = () => handlePlayerClick(domino);
            } else {
                el.classList.add('disabled');
            }
        } else {
            el.classList.add('disabled');
        }
        
        playerHandEl.appendChild(el);
    });
}

function renderOpponentHand() {
    opponentHandEl.innerHTML = '';
    for (let i = 0; i < opponentHand.length; i++) {
        opponentHandEl.appendChild(createDominoElement(null, 'hidden'));
    }
}

// Logic
function getValidMoves(hand) {
    if (boardEnds.left === null) {
        return hand.map(d => ({ domino: d, side: 'first' }));
    }
    
    let moves = [];
    hand.forEach(d => {
        if (d.left === boardEnds.left || d.right === boardEnds.left) {
            moves.push({ domino: d, side: 'left' });
        }
        if (d.left === boardEnds.right || d.right === boardEnds.right) {
            if (!moves.some(m => m.domino.id === d.id && m.side === 'right')) {
                 moves.push({ domino: d, side: 'right' });
            }
        }
    });
    return moves;
}

function handlePlayerClick(domino) {
    if (!isMyTurn || !gameActive) return;
    
    let sidePlayed = 'first';
    
    if (boardEnds.left === null) {
        sidePlayed = 'first';
    } else {
        const moves = getValidMoves(playerHand).filter(m => m.domino.id === domino.id);
        if (moves.length === 1) {
            sidePlayed = moves[0].side;
        } else if (moves.length > 1) {
            sidePlayed = moves[0].side; // Default left for now, can improve UI later to ask
        } else {
            return;
        }
    }
    
    executePlayDomino(domino, sidePlayed, true);
    
    if (gameMode === 'online') {
        conn.send({ type: 'PLAY_DOMINO', domino: domino, side: sidePlayed });
    }
}

function receivePlayDomino(domino, side) {
    executePlayDomino(domino, side, false);
}

function executePlayDomino(domino, side, isMe) {
    if (isMe) {
        playerHand = playerHand.filter(d => d.id !== domino.id);
    } else {
        let idx = opponentHand.findIndex(d => d.id === domino.id);
        if (idx === -1) idx = 0; 
        opponentHand.splice(idx, 1);
    }
    
    let renderLeft = domino.left;
    let renderRight = domino.right;
    
    if (side === 'first') {
        boardEnds.left = domino.left;
        boardEnds.right = domino.right;
    } else if (side === 'left') {
        if (domino.right === boardEnds.left) {
            boardEnds.left = domino.left;
            renderLeft = domino.left;
            renderRight = domino.right;
        } else {
            boardEnds.left = domino.right;
            renderLeft = domino.right;
            renderRight = domino.left;
        }
    } else if (side === 'right') {
        if (domino.left === boardEnds.right) {
            boardEnds.right = domino.right;
            renderLeft = domino.left;
            renderRight = domino.right;
        } else {
            boardEnds.right = domino.left;
            renderLeft = domino.right;
            renderRight = domino.left;
        }
    }
    
    const el = createDominoElement({ left: renderLeft, right: renderRight, id: domino.id }, 'board');
    if (side === 'left') {
        boardEl.insertBefore(el, boardEl.firstChild);
    } else {
        boardEl.appendChild(el);
    }
    
    el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    
    updateUI();
    
    if (checkWin()) return;
    
    isMyTurn = !isMe;
    
    if (isMyTurn) {
        setStatus("دورك...");
        updateUI();
        if (getValidMoves(playerHand).length === 0 && boneyard.length === 0) {
           checkBlockedGame();
        }
    } else {
        setStatus(gameMode === 'online' ? "دور الخصم..." : "دور الكمبيوتر...");
        updateUI();
        if (gameMode === 'computer') {
            setTimeout(computerTurn, 1000);
        }
    }
}

// Computer AI
function computerPlayInitial() {
    let highest = findHighestDouble(opponentHand);
    let dominoToPlay = opponentHand.find(d => d.left === highest && d.right === highest);
    if (!dominoToPlay) dominoToPlay = opponentHand[0]; 
    
    executePlayDomino(dominoToPlay, 'first', false);
}

function computerTurn() {
    if (!gameActive || gameMode !== 'computer') return;
    
    let validMoves = getValidMoves(opponentHand);
    
    if (validMoves.length > 0) {
        validMoves.sort((a,b) => (b.domino.left + b.domino.right) - (a.domino.left + a.domino.right));
        let move = validMoves[0];
        executePlayDomino(move.domino, move.side, false);
    } else {
        if (boneyard.length > 0) {
            setStatus("الكمبيوتر يسحب حجر...");
            setTimeout(() => {
                const drawn = boneyard.pop();
                opponentHand.push(drawn);
                updateUI();
                setTimeout(computerTurn, 1000);
            }, 1000);
        } else {
            setStatus("الكمبيوتر يمرر الدور...");
            setTimeout(() => {
                isMyTurn = true;
                setStatus("دورك...");
                updateUI();
                if (getValidMoves(playerHand).length === 0 && boneyard.length === 0) {
                    checkBlockedGame();
                }
            }, 1500);
        }
    }
}

// Controls
function checkButtons() {
    if (!isMyTurn || !gameActive) {
        drawBtn.disabled = true;
        passBtn.disabled = true;
        return;
    }
    
    const hasValidMoves = getValidMoves(playerHand).length > 0;
    
    if (hasValidMoves || boardEnds.left === null) {
        drawBtn.disabled = true;
        passBtn.disabled = true;
    } else {
        if (boneyard.length > 0) {
            drawBtn.disabled = false;
            passBtn.disabled = true;
        } else {
            drawBtn.disabled = true;
            passBtn.disabled = false;
        }
    }
}

drawBtn.onclick = () => {
    if (!isMyTurn || boneyard.length === 0) return;
    const drawn = boneyard.pop();
    playerHand.push(drawn);
    updateUI();
    
    if (gameMode === 'online') {
        conn.send({ type: 'DRAW' });
    }
};

passBtn.onclick = () => {
    if (!isMyTurn) return;
    isMyTurn = false;
    
    if (gameMode === 'online') {
        conn.send({ type: 'PASS' });
        setStatus("دور الخصم...");
        updateUI();
    } else {
        setStatus("دور الكمبيوتر...");
        updateUI();
        setTimeout(computerTurn, 1000);
    }
};

// End Game Logic
function checkWin() {
    if (playerHand.length === 0) {
        endGame("مبروك! لقد فزت باللعبة!");
        return true;
    } else if (opponentHand.length === 0) {
        endGame(gameMode === 'online' ? "لقد فاز الخصم! حظاً أوفر المرة القادمة." : "لقد فاز الكمبيوتر! حظاً أوفر المرة القادمة.");
        return true;
    }
    return false;
}

function checkBlockedGame() {
    let pScore = playerHand.reduce((sum, d) => sum + d.left + d.right, 0);
    let cScore = opponentHand.reduce((sum, d) => sum + d.left + d.right, 0);
    
    let opponentName = gameMode === 'online' ? "الخصم" : "الكمبيوتر";
    
    let msg = `اللعبة مسدودة! نقاطك: ${pScore}، نقاط ${opponentName}: ${cScore}. `;
    if (pScore < cScore) {
        msg += "أنت الفائز!";
    } else if (cScore < pScore) {
        msg += opponentName + " هو الفائز!";
    } else {
        msg += "النتيجة تعادل!";
    }
    endGame(msg);
}

function endGame(msg) {
    gameActive = false;
    setStatus("انتهت اللعبة!");
    modalMessage.textContent = msg;
    modal.classList.remove('hidden');
    updateUI();
}

modalCloseBtn.onclick = () => {
    modal.classList.add('hidden');
    if (gameMode === 'online') {
        setStatus("في انتظار بدء اللعبة...");
    }
};

startBtn.onclick = () => {
    if (gameMode === 'online' && isHost) {
        initGame();
    } else if (gameMode === 'computer') {
        initGame();
    }
};

// --- CHAT LOGIC ---

chatSendBtn.onclick = () => {
    const msg = chatInput.value.trim();
    if (!msg || !conn) return;
    
    appendChatMessage(msg, 'me');
    conn.send({ type: 'CHAT', message: msg });
    chatInput.value = '';
};

chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        chatSendBtn.click();
    }
});

function appendChatMessage(msg, sender) {
    const div = document.createElement('div');
    div.className = `chat-msg ${sender}`;
    div.textContent = msg;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}
