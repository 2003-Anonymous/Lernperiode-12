"use strict";

const SYMBOLS = [
    { file: "pharaoh.jpg", name: "Pharao", multiplier: 15 },
    { file: "anubis.jpg", name: "Anubis", multiplier: 10 },
    { file: "scarab.jpg", name: "Skarabäus", multiplier: 8 },
    { file: "cobra.jpg", name: "Kobra", multiplier: 6 },
    { file: "ankh.jpg", name: "Ankh", multiplier: 5 },
    { file: "pyramid.jpg", name: "Pyramide", multiplier: 3 },
    { file: "free_spins.png", name: "Free Spins", multiplier: 0 }
];

const STORAGE_KEY = "casinoRoyalBalance";
const BETS = [10, 25, 50, 100];
const IMAGE_FOLDER = "images/Pharao/";
const JACKPOT = 100000;

const OUTCOMES = [
    {
        probability: 37,
        matching: 0,
        multiplier: 0,
        name: "Verlust"
    },
    {
        probability: 3,
        matching: 0,
        multiplier: 0,
        name: "5 Freispiele",
        bonus: true
    },
    {
        probability: 34,
        matching: 3,
        multiplier: 2,
        symbol: 5,
        name: "Kleiner Gewinn"
    },
    {
        probability: 20,
        matching: 3,
        multiplier: 5,
        symbol: 4,
        name: "Mittlerer Gewinn"
    },
    {
        probability: 5,
        matching: 4,
        multiplier: 15,
        symbol: 1,
        name: "Grosser Gewinn"
    },
    {
        probability: 0.99,
        matching: 5,
        multiplier: 50,
        symbol: 2,
        name: "Mega-Gewinn"
    },
    {
        probability: 0.01,
        matching: 5,
        multiplier: 0,
        symbol: 0,
        name: "Jackpot",
        jackpot: true
    }
];

const spinSound = new Audio("sounds/slotmachine.mp3");

spinSound.volume = 0.6;
spinSound.loop = true;
spinSound.preload = "auto";

const tracks = Array.from(
    { length: 5 },
    (_, i) => document.getElementById(`reel${i}`)
);

const balanceEl = document.getElementById("balance");
const betEl = document.getElementById("betValue");
const messageEl = document.getElementById("message");
const winEl = document.getElementById("lastWin");
const freeSpinsEl = document.getElementById("freeSpins");

const spinButton = document.getElementById("spinButton");
const autoButton = document.getElementById("autoButton");
const minusButton = document.getElementById("betMinus");
const plusButton = document.getElementById("betPlus");
const maxButton = document.getElementById("maxBet");

const machine = document.querySelector(".slot-machine");

const processedImages = new Map();

let betIndex = 0;
let spinning = false;
let autoSpin = false;
let freeSpins = 0;
let balance = loadBalance();
let bonusBet = 10;
let ready = false;
let autoRounds = 0;
let autoTimer = null;

function loadBalance() {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (raw === null) {
        return 1000;
    }

    const value = Number(raw);

    return Number.isFinite(value) && value >= 0
        ? Math.round(value * 100) / 100
        : 1000;
}

function saveBalance() {
    balance = Math.round(balance * 100) / 100;

    localStorage.setItem(
        STORAGE_KEY,
        balance.toFixed(2)
    );

    balanceEl.textContent = balance.toLocaleString("de-CH");
}

function formatMoney(value) {
    return value.toLocaleString("de-CH") + " CHF";
}

function currentBet() {
    return BETS[betIndex];
}

function randomSymbol() {
    return SYMBOLS[
        Math.floor(Math.random() * SYMBOLS.length)
    ];
}

function imagePath(file) {
    return IMAGE_FOLDER + file;
}

function isWhite(data, index) {
    const r = data[index];
    const g = data[index + 1];
    const b = data[index + 2];

    return r > 235 && g > 235 && b > 235;
}

function removeWhiteBackground(image) {
    const canvas = document.createElement("canvas");

    const width = image.naturalWidth;
    const height = image.naturalHeight;

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", {
        willReadFrequently: true
    });

    if (!context) {
        return image.src;
    }

    context.drawImage(image, 0, 0);

    const imageData = context.getImageData(
        0, 0, width, height
    );

    const data = imageData.data;
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);

    let head = 0;
    let tail = 0;

    function addPixel(x, y) {
        if (
            x < 0 ||
            y < 0 ||
            x >= width ||
            y >= height
        ) {
            return;
        }

        const position = y * width + x;

        if (visited[position]) {
            return;
        }

        visited[position] = 1;

        if (isWhite(data, position * 4)) {
            queue[tail++] = position;
        }
    }

    for (let x = 0; x < width; x++) {
        addPixel(x, 0);
        addPixel(x, height - 1);
    }

    for (let y = 0; y < height; y++) {
        addPixel(0, y);
        addPixel(width - 1, y);
    }

    while (head < tail) {
        const position = queue[head++];

        const x = position % width;
        const y = Math.floor(position / width);

        data[position * 4 + 3] = 0;

        addPixel(x - 1, y);
        addPixel(x + 1, y);
        addPixel(x, y - 1);
        addPixel(x, y + 1);
    }

    context.putImageData(imageData, 0, 0);

    return canvas.toDataURL("image/png");
}

function prepareImages() {
    return Promise.all(
        SYMBOLS.map(symbol => {
            return new Promise(resolve => {
                const img = new Image();

                img.onload = () => {
                    try {
                        const source =
                            symbol.file === "ankh.jpg"
                                ? removeWhiteBackground(img)
                                : img.src;

                        processedImages.set(
                            symbol.file,
                            source
                        );

                    } catch (error) {
                        processedImages.set(
                            symbol.file,
                            img.src
                        );
                    }

                    resolve();
                };

                img.onerror = () => {
                    processedImages.set(
                        symbol.file,
                        imagePath(symbol.file)
                    );

                    resolve();
                };

                img.src = imagePath(symbol.file);
            });
        })
    );
}

function createSymbol(symbol) {
    const cell = document.createElement("div");

    cell.className = "symbol";

    const img = document.createElement("img");

    img.src = processedImages.get(symbol.file)
        || imagePath(symbol.file);

    img.alt = symbol.name;
    img.draggable = false;

    cell.appendChild(img);

    return cell;
}

function showColumn(track, column) {
    track.classList.remove("rolling");

    track.style.transform = "";

    track.replaceChildren(
        ...column.map(createSymbol)
    );
}

function animateColumn(track) {
    const sequence = Array.from(
        { length: 12 },
        randomSymbol
    );

    track.replaceChildren(
        ...sequence.concat(sequence).map(createSymbol)
    );

    track.classList.remove("rolling");

    void track.offsetWidth;

    track.classList.add("rolling");
}

function wait(ms) {
    return new Promise(
        resolve => setTimeout(resolve, ms)
    );
}

function playSpinSound() {
    spinSound.pause();
    spinSound.currentTime = 0;

    spinSound.play().catch(() => {});
}

function stopSpinSound() {
    spinSound.pause();
    spinSound.currentTime = 0;
}

function updateFreeSpins() {
    freeSpinsEl.textContent = freeSpins;
}

function updateControls() {
    betEl.textContent = formatMoney(currentBet());

    minusButton.disabled =
        !ready ||
        spinning ||
        autoSpin ||
        freeSpins > 0 ||
        betIndex === 0;

    plusButton.disabled =
        !ready ||
        spinning ||
        autoSpin ||
        freeSpins > 0 ||
        betIndex === BETS.length - 1;

    maxButton.disabled =
        !ready ||
        spinning ||
        autoSpin ||
        freeSpins > 0;

    spinButton.disabled =
        !ready ||
        spinning ||
        autoSpin ||
        (balance < currentBet() && freeSpins === 0);

    autoButton.textContent = autoSpin
        ? "AUTO PLAY: AN"
        : "AUTO PLAY: AUS";

    autoButton.setAttribute(
        "aria-pressed",
        String(autoSpin)
    );
}

function setBet(index) {
    if (
        spinning ||
        autoSpin ||
        freeSpins > 0 ||
        !ready
    ) {
        return;
    }

    betIndex = Math.max(
        0,
        Math.min(BETS.length - 1, index)
    );

    updateControls();
}

function chooseOutcome() {
    let random = Math.random() * 100;

    for (const outcome of OUTCOMES) {
        random -= outcome.probability;

        if (random < 0) {
            return outcome;
        }
    }

    return OUTCOMES[OUTCOMES.length - 1];
}

function generateColumns(outcome) {
    const normal = SYMBOLS.slice(0, 6);

    const pick = () =>
        normal[Math.floor(Math.random() * normal.length)];

    const columns = Array.from(
        { length: 5 },
        () => Array.from(
            { length: 3 },
            pick
        )
    );

    if (outcome.bonus) {
        [0, 2, 4].forEach(i => {
            columns[i][1] = SYMBOLS[6];
        });

    } else if (outcome.matching) {
        const symbol = SYMBOLS[outcome.symbol];

        for (let i = 0; i < outcome.matching; i++) {
            columns[i][1] = symbol;
        }

        if (outcome.matching < 5) {
            const others = normal.filter(
                s => s !== symbol
            );

            columns[outcome.matching][1] =
                others[
                    Math.floor(Math.random() * others.length)
                ];
        }

    } else if (
        columns[0][1] === columns[1][1] &&
        columns[0][1] === columns[2][1]
    ) {
        const others = normal.filter(
            s => s !== columns[0][1]
        );

        columns[2][1] =
            others[
                Math.floor(Math.random() * others.length)
            ];
    }

    return columns;
}

function stopAuto() {
    autoSpin = false;

    clearTimeout(autoTimer);

    autoTimer = null;

    updateControls();
}

async function spin() {
    if (spinning || !ready) {
        return;
    }

    balance = loadBalance();

    balanceEl.textContent =
        balance.toLocaleString("de-CH");

    const isFreeSpin = freeSpins > 0;

    const stake = isFreeSpin
        ? bonusBet
        : currentBet();

    if (!isFreeSpin && balance < stake) {
        autoSpin = false;

        messageEl.textContent =
            "Nicht genügend Spielgeld!";

        updateControls();

        return;
    }

    spinning = true;

    if (autoSpin) {
        autoRounds--;
    }

    playSpinSound();

    machine.classList.remove("winner");

    if (isFreeSpin) {
        freeSpins--;

        updateFreeSpins();

    } else {
        balance -= stake;

        saveBalance();
    }

    updateControls();

    messageEl.textContent = isFreeSpin
        ? "Kostenloser Spin läuft..."
        : "Die Walzen drehen sich...";

    winEl.textContent = "0 CHF";

    const outcome = chooseOutcome();
    const columns = generateColumns(outcome);

    tracks.forEach(animateColumn);

    try {
        for (let i = 0; i < tracks.length; i++) {
            await wait(i === 0 ? 1100 : 450);

            showColumn(
                tracks[i],
                columns[i]
            );
        }

        const bonus = Boolean(outcome.bonus);

        if (bonus) {
            bonusBet = stake;
            freeSpins += 5;

            updateFreeSpins();
        }

        const result = {
            payout: outcome.jackpot
                ? JACKPOT
                : stake * outcome.multiplier,

            matching: outcome.matching,
            name: outcome.name
        };

        if (outcome.jackpot) {
            stopAuto();
        }

        if (result.payout > 0) {
            balance = loadBalance() + result.payout;

            saveBalance();

            winEl.textContent =
                formatMoney(result.payout);

            machine.classList.add("winner");
        }

        if (bonus) {
            messageEl.textContent = result.payout > 0
                ? "★ 5 FREE SPINS und " +
                  formatMoney(result.payout) +
                  " gewonnen! ★"
                : "★ BONUS! 5 FREE SPINS! ★";

            machine.classList.add("winner");

        } else if (result.payout > 0) {
            messageEl.textContent =
                "★ " +
                result.matching +
                "× " +
                result.name +
                "! " +
                formatMoney(result.payout) +
                " gewonnen! ★";

        } else {
            messageEl.textContent = isFreeSpin
                ? "Free Spin beendet! Noch " +
                  freeSpins +
                  " übrig."
                : "Kein Gewinn! Versuche es erneut.";
        }

    } finally {
        stopSpinSound();

        spinning = false;

        if (
            balance < currentBet() &&
            freeSpins === 0
        ) {
            autoSpin = false;
        }

        updateControls();
    }

    if (autoSpin && autoRounds > 0) {
        autoTimer = setTimeout(() => {
            if (autoSpin && !spinning) {
                spin();
            }
        }, 800);

    } else if (autoSpin) {
        stopAuto();
    }
}

minusButton.addEventListener("click", () => {
    setBet(betIndex - 1);
});

plusButton.addEventListener("click", () => {
    setBet(betIndex + 1);
});

maxButton.addEventListener("click", () => {
    setBet(BETS.length - 1);
});

spinButton.addEventListener("click", spin);

autoButton.addEventListener("click", () => {
    if (autoSpin) {
        stopAuto();
        return;
    }

    autoSpin = true;
    autoRounds = 10;

    updateControls();

    if (autoSpin && !spinning) {
        spin();
    }
});

function createPayoutTable() {
    const rows = document.getElementById("payoutRows");

    rows.replaceChildren();

    for (const outcome of OUTCOMES) {
        const row = document.createElement("div");

        if (
            outcome.symbol !== undefined ||
            outcome.bonus
        ) {
            const symbol =
                SYMBOLS[outcome.bonus ? 6 : outcome.symbol];

            const img = document.createElement("img");

            img.src = processedImages.get(symbol.file)
                || imagePath(symbol.file);

            img.alt = symbol.name;

            row.append(img);
        }

        const label = document.createElement("span");

        const payout = outcome.jackpot
            ? "100'000 CHF"
            : outcome.bonus
                ? "5 Freispiele"
                : outcome.multiplier + "× Einsatz";

        label.textContent =
            outcome.name +
            " | " +
            outcome.probability.toLocaleString("de-CH") +
            " % | " +
            payout +
            (
                outcome.matching
                    ? " | " +
                      outcome.matching +
                      "× " +
                      SYMBOLS[outcome.symbol].name
                    : ""
            );

        row.append(label);
        rows.append(row);
    }

    document.getElementById("jackpotValue").textContent =
        "100'000 CHF";

    document.querySelector(".jackpot small").textContent =
        "Fixer Spielgeld-Jackpot · 0,01 % Wahrscheinlichkeit";

    const paragraphs =
        document.querySelectorAll(".paytable p");

    paragraphs[0].textContent =
        "60 % direkte Gewinnchance auf der mittleren Reihe. " +
        "Zusätzlich 3 % Chance auf Freispiele.";

    paragraphs[1].textContent =
        "Die Auszahlung richtet sich nach der Gewinntabelle. " +
        "Fünf Pharaonen ergeben den fixen Jackpot.";

    paragraphs[2].textContent =
        "Drei Free-Spin-Symbole ergeben 5 Freispiele " +
        "mit dem ursprünglichen Einsatz.";
}

window.addEventListener("pagehide", () => {
    stopAuto();
    stopSpinSound();
});

window.addEventListener("pageshow", () => {
    balance = loadBalance();

    balanceEl.textContent =
        balance.toLocaleString("de-CH");

    updateControls();
});

window.addEventListener("storage", event => {
    if (
        event.key === STORAGE_KEY ||
        event.key === null
    ) {
        balance = loadBalance();

        balanceEl.textContent =
            balance.toLocaleString("de-CH");

        updateControls();
    }
});

async function initializeGame() {
    spinButton.disabled = true;
    autoButton.disabled = true;

    messageEl.textContent =
        "Symbole werden geladen...";

    await prepareImages();

    tracks.forEach(track => {
        showColumn(
            track,
            Array.from(
                { length: 3 },
                randomSymbol
            )
        );
    });

    createPayoutTable();

    balance = loadBalance();

    saveBalance();

    ready = true;

    updateFreeSpins();
    updateControls();

    autoButton.disabled = false;

    messageEl.textContent =
        "Wähle deinen Einsatz und starte den Spin!";
}

initializeGame();