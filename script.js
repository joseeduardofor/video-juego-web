document.addEventListener('DOMContentLoaded', () => {
    const COLS = 10;
    const ROWS = 20;
    const BLOCK_SIZE = 32;
    const canvas = document.getElementById('tetris-board');
    const boardOffsetX = () => (canvas.width - (COLS * BLOCK_SIZE)) / 2;
    const boardOffsetY = () => (canvas.height - (ROWS * BLOCK_SIZE)) / 2;
    const ctx = canvas.getContext('2d');
    const boardContainer = document.getElementById('board-container');
    const nextCanvas = document.getElementById('next-piece');
    const nextCtx = nextCanvas ? nextCanvas.getContext('2d') : null;
    const holdCanvas = document.getElementById('hold-piece');
    const holdCtx = holdCanvas ? holdCanvas.getContext('2d') : null;
    const holdBox = document.getElementById('hold-box');

    const btnMute = document.getElementById('btn-mute');
    const btnPause = document.getElementById('btn-pause');
    const btnRestart = document.getElementById('btn-restart');
    const btnStart = document.getElementById('btn-start');
    const startOverlay = document.getElementById('start-overlay');
    const modeCards = document.querySelectorAll('.mode-card');

    const statTime = document.getElementById('stat-time');
    const statScore = document.getElementById('stat-score');
    const statLevel = document.getElementById('stat-level');
    const statSpeed = document.getElementById('stat-speed');
    const statCombo = document.getElementById('stat-combo');
    const statRecord = document.getElementById('stat-record');
    const statLives = document.getElementById('stat-lives');
    const statPrecision = document.getElementById('stat-precision');
    const systemClock = document.getElementById('system-clock');
    const systemDate = document.getElementById('system-date');
    const fpsCounter = document.getElementById('fps-counter');
    const particleLayer = document.getElementById('particle-layer');
    const keycaps = document.querySelectorAll('.keycap');

    let isMuted = false;
    let mode = 'classic';
    let board = [];
    let currentPiece = null;
    let nextPiece = null;
    let holdPiece = null;
    let holdUsed = false;
    let score = 0;
    let level = 1;
    let lines = 0;
    let combo = 0;
    let elapsedTime = 0;
    let gameStarted = false;
    let gamePaused = false;
    let gameOver = false;
    let softDropActive = false;
    let gameStartTime = 0;
    let record = 0;
    let lives = 3;
    let precision = 100;
    let fps = 82;

    let dropTimer = null;
    let uiTimer = null;

    const modeSettings = {
        slow: { interval: 1300 },
        easy: { interval: 1000 },
        classic: { interval: 700 },
        hard: { interval: 350 },
        extreme: { interval: 220 },
        infinite: { interval: 180 }
    };

    const tetrominoes = {
        I: { color: '#00E5FF', shape: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]] },
        J: { color: '#8A2BE2', shape: [[1, 0, 0], [1, 1, 1], [0, 0, 0]] },
        L: { color: '#FF8C00', shape: [[0, 0, 1], [1, 1, 1], [0, 0, 0]] },
        O: { color: '#FFD700', shape: [[1, 1], [1, 1]] },
        S: { color: '#00FF9D', shape: [[0, 1, 1], [1, 1, 0], [0, 0, 0]] },
        T: { color: '#FF2D95', shape: [[0, 1, 0], [1, 1, 1], [0, 0, 0]] },
        Z: { color: '#ff4d4d', shape: [[1, 1, 0], [0, 1, 1], [0, 0, 0]] }
    };

    let audioCtx = null;
    const ensureAudio = () => {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();
    };

    const beep = (freq = 440, duration = 0.08, type = 'square', volume = 0.15, delay = 0) => {
        if (isMuted) return;
        ensureAudio();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + delay);
        gain.gain.setValueAtTime(volume, audioCtx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + duration);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(audioCtx.currentTime + delay);
        osc.stop(audioCtx.currentTime + delay + duration);
    };

    const sfx = {
        move: () => beep(220, 0.05, 'square', 0.08),
        rotate: () => beep(330, 0.06, 'square', 0.1),
        drop: () => beep(110, 0.12, 'sawtooth', 0.15),
        hold: () => beep(440, 0.06, 'sine', 0.1),
        button: () => beep(500, 0.04, 'square', 0.08),
        clear: (linesCleared) => {
            const notes = [523, 659, 784, 1046];
            for (let i = 0; i < Math.min(linesCleared, notes.length); i += 1) {
                beep(notes[i], 0.12, 'triangle', 0.12, i * 0.06);
            }
        },
        levelup: () => {
            [523, 659, 784, 1046].forEach((freq, i) => beep(freq, 0.1, 'square', 0.12, i * 0.08));
        },
        gameover: () => {
            [392, 349, 294, 220].forEach((freq, i) => beep(freq, 0.25, 'sawtooth', 0.15, i * 0.18));
        }
    };

    let bgLoopTimer = null;
    const bgPatterns = {
        slow: { notes: [220, 261, 311, 261], step: 520 },
        easy: { notes: [261, 329, 392, 329], step: 420 },
        classic: { notes: [220, 277, 329, 277, 220, 165], step: 320 },
        hard: { notes: [196, 233, 277, 233, 196, 155, 233, 277], step: 180 },
        extreme: { notes: [147, 220, 261, 220, 196, 147], step: 180 },
        infinite: { notes: [196, 247, 311, 247, 196, 147], step: 160 }
    };
    let bgStepIndex = 0;

    const stopBgMusic = () => {
        if (bgLoopTimer) {
            clearInterval(bgLoopTimer);
            bgLoopTimer = null;
        }
    };

    const startBgMusic = () => {
        stopBgMusic();
        if (isMuted) return;
        const pattern = bgPatterns[mode] || bgPatterns.classic;
        bgStepIndex = 0;
        bgLoopTimer = setInterval(() => {
            const freq = pattern.notes[bgStepIndex % pattern.notes.length];
            beep(freq, pattern.step / 1000 * 0.9, 'triangle', 0.045);
            bgStepIndex += 1;
        }, pattern.step);
    };

    const createMatrix = (rows, cols) => Array.from({ length: rows }, () => Array(cols).fill(0));

    const clonePiece = (piece) => ({
        type: piece.type,
        matrix: piece.matrix.map(row => [...row]),
        color: piece.color,
        x: piece.x,
        y: piece.y
    });

    const createPiece = (type) => {
        const template = tetrominoes[type];
        const matrix = template.shape.map(row => [...row]);
        return {
            type,
            matrix,
            color: template.color,
            x: Math.floor(COLS / 2) - Math.ceil(matrix[0].length / 2),
            y: -1
        };
    };

    const getRandomPieceType = () => Object.keys(tetrominoes)[Math.floor(Math.random() * Object.keys(tetrominoes).length)];

    const canPlace = (piece, matrix = piece.matrix, offsetX = piece.x, offsetY = piece.y) => {
        for (let r = 0; r < matrix.length; r += 1) {
            for (let c = 0; c < matrix[r].length; c += 1) {
                if (!matrix[r][c]) continue;
                const newX = offsetX + c;
                const newY = offsetY + r;
                if (newX < 0 || newX >= COLS || newY >= ROWS) return false;
                if (newY >= 0 && board[newY][newX]) return false;
            }
        }
        return true;
    };

    const mergePiece = () => {
        currentPiece.matrix.forEach((row, r) => {
            row.forEach((cell, c) => {
                if (cell) {
                    const y = currentPiece.y + r;
                    const x = currentPiece.x + c;
                    if (y >= 0) board[y][x] = currentPiece.color;
                }
            });
        });
        boardContainer.classList.remove('settle-fx');
        void boardContainer.offsetWidth;
        boardContainer.classList.add('settle-fx');
        beep(90, 0.06, 'sine', 0.1);
        checkHalfwayShift();
    };

    const getStackHeight = () => {
        for (let r = 0; r < ROWS; r += 1) {
            if (board[r].some(cell => cell)) return ROWS - r;
        }
        return 0;
    };

    let halfwayTriggered = false;

    const checkHalfwayShift = () => {
        const stackHeight = getStackHeight();
        if (stackHeight >= ROWS / 2) {
            if (!halfwayTriggered) {
                halfwayTriggered = true;
                compactStackDown();
            }
        } else {
            halfwayTriggered = false;
        }
    };

    const compactStackDown = () => {
        for (let c = 0; c < COLS; c += 1) {
            const columnCells = [];
            for (let r = 0; r < ROWS; r += 1) {
                if (board[r][c]) columnCells.push(board[r][c]);
            }
            for (let r = 0; r < ROWS; r += 1) board[r][c] = 0;
            let writeRow = ROWS - 1;
            for (let i = columnCells.length - 1; i >= 0; i -= 1) {
                board[writeRow][c] = columnCells[i];
                writeRow -= 1;
            }
        }
        canvas.classList.remove('board-shift');
        void canvas.offsetWidth;
        canvas.classList.add('board-shift');
        beep(150, 0.3, 'sine', 0.12);
        beep(200, 0.3, 'sine', 0.08, 0.08);
        drawAll();
    };

    const clearLines = () => {
        let cleared = 0;
        for (let r = ROWS - 1; r >= 0; r -= 1) {
            if (board[r].every(cell => cell)) {
                board.splice(r, 1);
                board.unshift(Array(COLS).fill(0));
                cleared += 1;
                r += 1;
            }
        }
        if (cleared > 0) {
            const previousLevel = level;
            sfx.clear(cleared);
            combo += 1;
            const baseScore = [0, 100, 300, 500, 800][cleared] * level;
            score += baseScore + (combo > 1 ? 50 * (combo - 1) : 0);
            lines += cleared;
            level = Math.floor(lines / 10) + 1;
            if (level > previousLevel) {
                sfx.levelup();
                restartDropTimer();
            }
        } else {
            combo = 0;
        }
    };

    const spawnPiece = () => {
        currentPiece = nextPiece || createPiece(getRandomPieceType());
        nextPiece = createPiece(getRandomPieceType());
        holdUsed = false;
        if (!canPlace(currentPiece)) {
            endGame();
            return false;
        }
        return true;
    };

    const endGame = () => {
        gameOver = true;
        gamePaused = true;
        stopDropTimer();
        stopUiTimer();
        stopBgMusic();
        sfx.gameover();
        showOverlay('GAME OVER', 'REINTENTAR');
    };

    const movePiece = (deltaX, deltaY) => {
        if (!currentPiece || gamePaused || gameOver) return false;
        const newX = currentPiece.x + deltaX;
        const newY = currentPiece.y + deltaY;
        if (canPlace(currentPiece, currentPiece.matrix, newX, newY)) {
            currentPiece.x = newX;
            currentPiece.y = newY;
            if (deltaX !== 0) sfx.move();
            return true;
        }
        if (deltaY > 0) {
            mergePiece();
            clearLines();
            spawnPiece();
            return false;
        }
        return false;
    };

    const rotateMatrix = matrix => matrix[0].map((_, index) => matrix.map(row => row[index]).reverse());

    const rotatePiece = (direction = 1) => {
        if (!currentPiece || gamePaused || gameOver) return;
        const rotated = rotateMatrix(currentPiece.matrix);
        if (direction < 0) {
            const rotatedLeft = rotateMatrix(rotated);
            if (canPlace(currentPiece, rotatedLeft, currentPiece.x, currentPiece.y)) {
                currentPiece.matrix = rotatedLeft;
                sfx.rotate();
                return;
            }
        }
        const kicks = [0, -1, 1, -2, 2];
        for (const offset of kicks) {
            if (canPlace(currentPiece, rotated, currentPiece.x + offset, currentPiece.y)) {
                currentPiece.x += offset;
                currentPiece.matrix = rotated;
                sfx.rotate();
                return;
            }
        }
    };

    const hardDrop = () => {
        if (!currentPiece || gamePaused || gameOver) return;
        while (movePiece(0, 1)) {}
        sfx.drop();
    };

    const handleBoardPointer = (event) => {
        if (!gameStarted || gamePaused || gameOver) return;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        if (x < rect.width * 0.33) {
            movePiece(-1, 0);
        } else if (x > rect.width * 0.66) {
            movePiece(1, 0);
        } else if (y > rect.height * 0.65) {
            movePiece(0, 1);
        } else {
            rotatePiece(1);
        }
        drawAll();
    };

    const holdCurrentPiece = () => {
        if (!currentPiece || holdUsed || gamePaused || gameOver) return;
        if (!holdPiece) {
            holdPiece = clonePiece(currentPiece);
            if (!spawnPiece()) return;
        } else {
            const temp = clonePiece(currentPiece);
            currentPiece = clonePiece(holdPiece);
            currentPiece.x = Math.floor(COLS / 2) - Math.ceil(currentPiece.matrix[0].length / 2);
            currentPiece.y = -1;
            holdPiece = temp;
            if (!canPlace(currentPiece)) {
                endGame();
                return;
            }
        }
        holdUsed = true;
        sfx.hold();
        drawAll();
        holdBox.style.opacity = holdUsed ? '0.6' : '1';
    };

    const updateStats = () => {
        const minutes = String(Math.floor(elapsedTime / 60)).padStart(2, '0');
        const seconds = String(Math.floor(elapsedTime % 60)).padStart(2, '0');
        record = Math.max(record, score);
        precision = Math.max(60, Math.min(100, 100 - (lines * 1.7) + (combo * 0.8)));
        statTime.textContent = `${minutes}:${seconds}`;
        statScore.textContent = score.toLocaleString();
        statLevel.textContent = level;
        statSpeed.textContent = `${(1 + (level - 1) * 0.15).toFixed(1)}x`;
        statCombo.textContent = `x${combo}`;
        statRecord.textContent = record.toLocaleString();
        statLives.textContent = `${lives}`;
        statPrecision.textContent = `${precision.toFixed(0)}%`;
    };

    const createParticles = () => {
        particleLayer.innerHTML = '';
        for (let i = 0; i < 32; i += 1) {
            const particle = document.createElement('span');
            particle.className = 'particle';
            particle.style.left = `${Math.random() * 100}%`;
            particle.style.top = `${Math.random() * 100}%`;
            particle.style.animationDelay = `${Math.random() * 6}s`;
            particleLayer.appendChild(particle);
        }
    };

    const updateClock = () => {
        const now = new Date();
        systemClock.textContent = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        systemDate.textContent = now.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
        fpsCounter.textContent = `${fps} FPS`;
    };

    const shadeColor = (hex, percent) => {
        const num = parseInt(hex.replace('#', ''), 16);
        let r = (num >> 16) + percent;
        let g = ((num >> 8) & 0x00ff) + percent;
        let b = (num & 0x0000ff) + percent;
        r = Math.max(0, Math.min(255, r));
        g = Math.max(0, Math.min(255, g));
        b = Math.max(0, Math.min(255, b));
        return `rgb(${r}, ${g}, ${b})`;
    };

    const drawCell = (context, x, y, color, alpha = 1) => {
        const px = (x * BLOCK_SIZE) + boardOffsetX();
        const py = (y * BLOCK_SIZE) + boardOffsetY();
        const size = BLOCK_SIZE;
        const bevel = 4;

        context.save();
        context.globalAlpha = alpha;

        const grad = context.createLinearGradient(px, py, px + size, py + size);
        grad.addColorStop(0, shadeColor(color, 55));
        grad.addColorStop(0.5, color);
        grad.addColorStop(1, shadeColor(color, -45));
        context.fillStyle = grad;
        context.fillRect(px, py, size, size);

        context.fillStyle = shadeColor(color, 90);
        context.beginPath();
        context.moveTo(px, py);
        context.lineTo(px + size, py);
        context.lineTo(px + size - bevel, py + bevel);
        context.lineTo(px + bevel, py + bevel);
        context.lineTo(px, py + size);
        context.closePath();
        context.globalAlpha = alpha * 0.35;
        context.fill();

        context.fillStyle = shadeColor(color, -80);
        context.beginPath();
        context.moveTo(px + size, py);
        context.lineTo(px + size, py + size);
        context.lineTo(px, py + size);
        context.lineTo(px + bevel, py + size - bevel);
        context.lineTo(px + size - bevel, py + size - bevel);
        context.lineTo(px + size - bevel, py + bevel);
        context.closePath();
        context.globalAlpha = alpha * 0.35;
        context.fill();

        context.globalAlpha = alpha * 0.5;
        context.fillStyle = 'rgba(255,255,255,0.9)';
        context.beginPath();
        context.ellipse(px + size * 0.32, py + size * 0.3, size * 0.14, size * 0.09, -0.6, 0, Math.PI * 2);
        context.fill();

        context.globalAlpha = alpha;
        context.strokeStyle = 'rgba(0,0,0,0.5)';
        context.lineWidth = 1;
        context.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);

        context.restore();
    };

    const getGhostPiece = () => {
        if (!currentPiece) return null;
        const ghost = clonePiece(currentPiece);
        while (canPlace(ghost, ghost.matrix, ghost.x, ghost.y + 1)) {
            ghost.y += 1;
        }
        return ghost;
    };

    const drawBoard = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (let y = 0; y < ROWS; y += 1) {
            for (let x = 0; x < COLS; x += 1) {
                if (board[y][x]) {
                    drawCell(ctx, x, y, board[y][x]);
                }
            }
        }

        const ghostPiece = getGhostPiece();
        if (ghostPiece) {
            ghostPiece.matrix.forEach((row, r) => {
                row.forEach((cell, c) => {
                    if (cell) {
                        const px = ghostPiece.x + c;
                        const py = ghostPiece.y + r;
                        if (py >= 0) drawCell(ctx, px, py, ghostPiece.color, 0.25);
                    }
                });
            });
        }

        if (currentPiece) {
            currentPiece.matrix.forEach((row, r) => {
                row.forEach((cell, c) => {
                    if (cell) {
                        const px = currentPiece.x + c;
                        const py = currentPiece.y + r;
                        if (py >= 0) drawCell(ctx, px, py, currentPiece.color, 1);
                    }
                });
            });
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        const offsetX = boardOffsetX();
        const offsetY = boardOffsetY();
        for (let x = 0; x <= COLS; x += 1) {
            ctx.beginPath();
            ctx.moveTo(offsetX + (x * BLOCK_SIZE), offsetY);
            ctx.lineTo(offsetX + (x * BLOCK_SIZE), offsetY + (ROWS * BLOCK_SIZE));
            ctx.stroke();
        }
        for (let y = 0; y <= ROWS; y += 1) {
            ctx.beginPath();
            ctx.moveTo(offsetX, offsetY + (y * BLOCK_SIZE));
            ctx.lineTo(offsetX + (COLS * BLOCK_SIZE), offsetY + (y * BLOCK_SIZE));
            ctx.stroke();
        }
    };

    const drawPreview = (context, canvasElement, piece) => {
        if (!context || !canvasElement) return;
        context.clearRect(0, 0, canvasElement.width, canvasElement.height);
        context.fillStyle = 'rgba(0,0,0,0.5)';
        context.fillRect(0, 0, canvasElement.width, canvasElement.height);
        if (!piece) return;
        const matrix = piece.matrix;
        const blockSize = 20;
        const offsetX = (canvasElement.width / 2) - ((matrix[0].length * blockSize) / 2);
        const offsetY = (canvasElement.height / 2) - ((matrix.length * blockSize) / 2);
        matrix.forEach((row, r) => {
            row.forEach((cell, c) => {
                if (cell) {
                    context.fillStyle = piece.color;
                    context.fillRect(offsetX + c * blockSize, offsetY + r * blockSize, blockSize, blockSize);
                    context.strokeStyle = 'rgba(255,255,255,0.2)';
                    context.strokeRect(offsetX + c * blockSize, offsetY + r * blockSize, blockSize, blockSize);
                }
            });
        });
    };

    const drawAll = () => {
        drawBoard();
        drawPreview(nextCtx, nextCanvas, nextPiece);
        drawPreview(holdCtx, holdCanvas, holdPiece);
        updateStats();
    };

    const getDropInterval = () => {
        const baseInterval = Math.max(120, modeSettings[mode].interval - (level - 1) * 45);
        return softDropActive ? Math.max(60, baseInterval / 2.3) : baseInterval;
    };

    const stopDropTimer = () => {
        if (dropTimer) {
            clearInterval(dropTimer);
            dropTimer = null;
        }
    };

    const restartDropTimer = () => {
        stopDropTimer();
        if (!gameStarted || gamePaused || gameOver) return;
        dropTimer = setInterval(() => {
            movePiece(0, 1);
            drawAll();
        }, getDropInterval());
    };

    const stopUiTimer = () => {
        if (uiTimer) {
            clearInterval(uiTimer);
            uiTimer = null;
        }
    };

    const startUiTimer = () => {
        stopUiTimer();
        uiTimer = setInterval(() => {
            if (gameStarted && !gamePaused && !gameOver) {
                elapsedTime = Math.floor((performance.now() - gameStartTime) / 1000);
                updateStats();
            }
        }, 500);
    };

    const resetGame = () => {
        board = createMatrix(ROWS, COLS);
        score = 0;
        level = 1;
        lines = 0;
        combo = 0;
        elapsedTime = 0;
        gameStarted = true;
        gamePaused = false;
        gameOver = false;
        holdPiece = null;
        holdUsed = false;
        softDropActive = false;
        halfwayTriggered = false;
        nextPiece = createPiece(getRandomPieceType());
        currentPiece = createPiece(getRandomPieceType());
        gameStartTime = performance.now();
        startOverlay.classList.add('hidden');
        btnPause.innerHTML = '<i class="fas fa-pause"></i> PAUSAR';
        btnPause.classList.remove('btn-pink');
        btnPause.classList.add('btn-cyan');
        drawAll();
        restartDropTimer();
        startUiTimer();
        startBgMusic();
    };

    const showOverlay = (title, buttonLabel) => {
        startOverlay.classList.remove('hidden');
        startOverlay.querySelector('h3').textContent = title;
        startOverlay.querySelector('p').textContent = gameOver ? 'La partida terminó. Inténtalo de nuevo.' : 'Presiona el botón para comenzar el juego.';
        btnStart.innerHTML = `<i class="fas fa-play"></i> ${buttonLabel}`;
    };

    const startGame = () => {
        ensureAudio();
        isMuted = false;
        btnMute.innerHTML = '<i class="fas fa-volume-up"></i> Música';
        resetGame();
        sfx.button();
    };

    const togglePause = () => {
        if (!gameStarted || gameOver) return;
        gamePaused = !gamePaused;
        if (gamePaused) {
            stopDropTimer();
            stopBgMusic();
            btnPause.innerHTML = '<i class="fas fa-play"></i> REANUDAR';
            btnPause.classList.remove('btn-cyan');
            btnPause.classList.add('btn-pink');
        } else {
            restartDropTimer();
            startBgMusic();
            btnPause.innerHTML = '<i class="fas fa-pause"></i> PAUSAR';
            btnPause.classList.remove('btn-pink');
            btnPause.classList.add('btn-cyan');
        }
        sfx.button();
    };

    const setMode = (newMode) => {
        mode = newMode;
        modeCards.forEach(card => card.classList.toggle('active', card.dataset.mode === newMode));
        resetGame();
    };

    const triggerKeycap = (key) => {
        keycaps.forEach(keycap => {
            if (keycap.dataset.key === key) {
                keycap.classList.add('pressed');
                setTimeout(() => keycap.classList.remove('pressed'), 180);
            }
        });
    };

    btnMute.addEventListener('click', () => {
        isMuted = !isMuted;
        if (isMuted) {
            stopBgMusic();
            btnMute.innerHTML = '<i class="fas fa-volume-mute"></i> Música';
        } else {
            ensureAudio();
            if (gameStarted && !gamePaused && !gameOver) startBgMusic();
            btnMute.innerHTML = '<i class="fas fa-volume-up"></i> Música';
            sfx.button();
        }
    });

    if (btnPause) {
        btnPause.addEventListener('click', () => {
            togglePause();
        });
    }

    if (btnRestart) {
        btnRestart.addEventListener('click', () => {
            sfx.button();
            resetGame();
        });
    }

    if (btnStart) {
        btnStart.addEventListener('click', () => {
            startGame();
        });
    }

    if (holdBox) {
        holdBox.addEventListener('click', () => {
            if (!gameStarted || gameOver) return;
            holdCurrentPiece();
        });
    }

    canvas.addEventListener('pointerdown', handleBoardPointer);

    modeCards.forEach(card => {
        card.addEventListener('click', () => {
            ensureAudio();
            sfx.button();
            const selectedMode = card.dataset.mode;
            setMode(selectedMode);
        });
    });

    window.addEventListener('keydown', (event) => {
        const keyName = event.code === 'Space' ? 'Space' : event.code;
        triggerKeycap(keyName);

        if (event.key === 'ArrowDown' && !softDropActive) {
            softDropActive = true;
            restartDropTimer();
        }

        if (!gameStarted || gameOver) {
            if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                startGame();
            }
            return;
        }

        switch (event.key) {
            case 'ArrowLeft':
                event.preventDefault();
                movePiece(-1, 0);
                break;
            case 'ArrowRight':
                event.preventDefault();
                movePiece(1, 0);
                break;
            case 'ArrowDown':
                event.preventDefault();
                movePiece(0, 1);
                break;
            case ' ':
                event.preventDefault();
                hardDrop();
                break;
            case 'z':
            case 'Z':
                event.preventDefault();
                rotatePiece(-1);
                break;
            case 'x':
            case 'X':
                event.preventDefault();
                rotatePiece(1);
                break;
            case 'p':
            case 'P':
                event.preventDefault();
                togglePause();
                break;
            case 'c':
            case 'C':
                event.preventDefault();
                holdCurrentPiece();
                break;
            case 'r':
            case 'R':
                event.preventDefault();
                resetGame();
                break;
            default:
                break;
        }
        drawAll();
    });

    window.addEventListener('keyup', (event) => {
        if (event.key === 'ArrowDown') {
            softDropActive = false;
            restartDropTimer();
        }
    });

    board = createMatrix(ROWS, COLS);
    createParticles();
    updateClock();
    setInterval(updateClock, 1000);
    setInterval(() => { fps = Math.max(60, Math.min(120, 82 + Math.round(Math.random() * 10) - 3)); }, 1000);

    drawAll();
});
