
const db = window.supabaseClient;

// --------------------------------------------------
// DOM-Elemente
// --------------------------------------------------

const $ = id => document.getElementById(id);

const playerName = $("playerName");
const joinButton = $("joinButton");
const message = $("message");

const joinSection = $("joinSection");
const gameSection = $("gameSection");
const currentPlayerName = $("currentPlayerName");

const roundDisplay = $("roundDisplay");
const roundStatus = $("roundStatus");
const gameMessage = $("gameMessage");

const adminMenuButton = $("adminMenuButton");
const adminMenuOverlay = $("adminMenuOverlay");
const closeAdminMenuButton = $("closeAdminMenuButton");

const startRoundButton = $("startRoundButton");
const resetRoundButton = $("resetRoundButton");
const forceNextRoundButton = $("forceNextRoundButton");
const finishGameButton = $("finishGameButton");
const restartGameButton = $("restartGameButton");

const adminConfirmPanel = $("adminConfirmPanel");
const adminConfirmTitle = $("adminConfirmTitle");
const adminConfirmText = $("adminConfirmText");
const adminCancelButton = $("adminCancelButton");
const adminExecuteButton = $("adminExecuteButton");
const adminMessage = $("adminMessage");

// Testmodus
const testModeToggle = $("testModeToggle");
const testModeStatus = $("testModeStatus");

const votingSection = $("votingSection");
const waitingSection = $("waitingSection");
const voteOptions = $("voteOptions");
const submitVoteButton = $("submitVoteButton");
const voteMessage = $("voteMessage");

const progressRing = $("progressRing");
const progressCount = $("progressCount");
const waitingMessage = $("waitingMessage");

const resultsSection = $("resultsSection");
const resultSubtitle = $("resultSubtitle");
const correctPlayerNameElement = $("correctPlayerName");
const voteChart = $("voteChart");
const correctGuessers = $("correctGuessers");

const leaderboardSection = $("leaderboardSection");
const leaderboardContent = $("leaderboardContent");

// --------------------------------------------------
// Spielvariablen
// --------------------------------------------------

let currentPlayer = null;
let currentRound = 0;
let totalRounds = 45;
let allPlayers = [];
let selectedVoteId = null;

let loadingState = false;
let leaderboardLoaded = false;
let adminActionRunning = false;
let pendingAdminAction = null;
let testModeUpdating = false;
let lastGameStatus = null;


// --------------------------------------------------
// Hilfsfunktionen
// --------------------------------------------------

function showMessage(element, text, type = "danger") {
    element.textContent = text;
    element.className = `small mt-2 mb-0 text-${type}`;
}

function hideRoundSections() {
    votingSection.classList.add("d-none");
    waitingSection.classList.add("d-none");
    resultsSection.classList.add("d-none");
}

function isAdmin() {
    return currentPlayer?.role === "admin";
}

function setAdminButtonsDisabled(disabled) {
    [
        startRoundButton,
        resetRoundButton,
        forceNextRoundButton,
        finishGameButton,
        restartGameButton,
        adminCancelButton,
        adminExecuteButton,
        testModeToggle
    ].forEach(button => {
        if (button) button.disabled = disabled;
    });
}


// --------------------------------------------------
// Admin-Menü
// --------------------------------------------------

function openAdminMenu() {
    if (!isAdmin()) return;

    adminMenuOverlay.classList.remove("d-none");
    adminMenuButton.setAttribute("aria-expanded", "true");
}

function closeAdminMenu() {
    adminMenuOverlay.classList.add("d-none");
    adminMenuButton.setAttribute("aria-expanded", "false");
    cancelAdminConfirmation();
}

function updateAdminMenuVisibility() {
    if (!isAdmin()) {
        adminMenuButton.classList.add("d-none");
        closeAdminMenu();
        return;
    }

    adminMenuButton.classList.remove("d-none");
}

function resetAdminMenuButtons() {
    startRoundButton.classList.add("d-none");
    resetRoundButton.classList.add("d-none");
    forceNextRoundButton.classList.add("d-none");
    finishGameButton.classList.add("d-none");
    restartGameButton.classList.add("d-none");
}

function showAdminMessage(text, type = "info") {
    showMessage(adminMessage, text, type);
}

function showAdminConfirmation(action, title, description) {
    if (!isAdmin() || adminActionRunning) return;

    pendingAdminAction = action;

    adminConfirmTitle.textContent = title;
    adminConfirmText.textContent = description;

    adminConfirmPanel.classList.remove("d-none");
    adminExecuteButton.textContent = "Ausführen";
    adminExecuteButton.className = "btn btn-danger w-50";

    adminMessage.textContent = "";
}

function cancelAdminConfirmation() {
    pendingAdminAction = null;

    adminConfirmPanel.classList.add("d-none");

    if (adminMessage) {
        adminMessage.textContent = "";
    }
}

function updateAdminMenuForGameState(status, round) {
    resetAdminMenuButtons();

    if (!isAdmin()) return;

    restartGameButton.classList.remove("d-none");

    if (status === "waiting") {
        startRoundButton.textContent = "Erste Runde starten";
        startRoundButton.classList.remove("d-none");
    }

    if (status === "active") {
        resetRoundButton.classList.remove("d-none");
        finishGameButton.classList.remove("d-none");

        if (round < totalRounds) {
            forceNextRoundButton.classList.remove("d-none");
        }
    }

    if (status === "finished") {
        restartGameButton.classList.remove("d-none");
    }
}


// --------------------------------------------------
// Testmodus
// --------------------------------------------------

function updateTestModeDisplay(enabled) {
    if (!testModeToggle || !testModeStatus) return;

    testModeToggle.checked = enabled;

    if (enabled) {
        testModeStatus.textContent =
            "Testlauf ist eingeschaltet. Neue Runden erhalten automatisch 15 Stimmen.";
        testModeStatus.className = "small text-success mt-2 mb-0";
    } else {
        testModeStatus.textContent =
            "Testlauf ist ausgeschaltet. Alle Spieler stimmen selbst ab.";
        testModeStatus.className = "small text-secondary mt-2 mb-0";
    }
}

async function loadTestMode() {
    if (!isAdmin() || testModeUpdating) return;

    const { data, error } = await db
        .from("game_state")
        .select("test_mode")
        .eq("id", 1)
        .single();

    if (error) {
        showAdminMessage(
            "Testmodus konnte nicht geladen werden: " + error.message,
            "danger"
        );
        return;
    }

    updateTestModeDisplay(Boolean(data.test_mode));
}

async function changeTestMode(enabled) {
    if (!isAdmin() || testModeUpdating) return;

    testModeUpdating = true;
    testModeToggle.disabled = true;

    const { data, error } = await db.rpc("admin_set_test_mode", {
        p_admin_player_id: currentPlayer.id,
        p_enabled: enabled
    });

    testModeUpdating = false;
    testModeToggle.disabled = false;

    if (error) {
        updateTestModeDisplay(!enabled);
        showAdminMessage(
            "Testmodus konnte nicht geändert werden: " + error.message,
            "danger"
        );
        return;
    }

    updateTestModeDisplay(Boolean(data.test_mode));

    showAdminMessage(
        enabled
            ? "Testlauf eingeschaltet. Ab der nächsten Runde werden Stimmen automatisch erzeugt."
            : "Testlauf ausgeschaltet. Ab der nächsten Runde stimmen alle wieder selbst ab.",
        "success"
    );
}

if (testModeToggle) {
    testModeToggle.addEventListener("change", () => {
        changeTestMode(testModeToggle.checked);
    });
}


// --------------------------------------------------
// Spielerliste laden
// --------------------------------------------------

async function loadPlayers() {
    playerName.innerHTML =
        '<option value="">Spielerliste wird geladen ...</option>';

    playerName.disabled = true;

    const { data, error } = await db
        .from("players")
        .select("id, name, role")
        .order("name");

    if (error) {
        playerName.innerHTML =
            '<option value="">Fehler beim Laden</option>';

        showMessage(
            message,
            "Die Spielerliste konnte nicht geladen werden: " + error.message
        );
        return;
    }

    allPlayers = data;

    playerName.innerHTML =
        '<option value="">Bitte auswählen ...</option>';

    data.forEach(player => {
        const option = document.createElement("option");
        option.value = player.id;
        option.textContent = player.name;
        playerName.appendChild(option);
    });

    playerName.disabled = false;

    const savedPlayer = localStorage.getItem("songQuizPlayer");

    if (savedPlayer) {
        try {
            const player = JSON.parse(savedPlayer);
            playerName.value = String(player.id);
        } catch {
            localStorage.removeItem("songQuizPlayer");
        }
    }

    createVoteButtons();
}


// --------------------------------------------------
// Abstimmungsbuttons
// --------------------------------------------------

function createVoteButtons() {
    voteOptions.innerHTML = "";

    allPlayers.forEach(player => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "vote-option";
        button.textContent = player.name;
        button.dataset.playerId = player.id;

        button.addEventListener("click", () => {
            selectVote(String(player.id));
        });

        voteOptions.appendChild(button);
    });

    const meinLiedButton = document.createElement("button");

    meinLiedButton.type = "button";
    meinLiedButton.className = "vote-option mein-lied";
    meinLiedButton.textContent = "♫ Mein Lied";
    meinLiedButton.dataset.playerId = "mein-lied";

    meinLiedButton.addEventListener("click", () => {
        selectVote("mein-lied");
    });

    voteOptions.appendChild(meinLiedButton);
}

function selectVote(value) {
    selectedVoteId = value;

    document.querySelectorAll(".vote-option").forEach(button => {
        button.classList.toggle(
            "selected",
            button.dataset.playerId === value
        );
    });

    submitVoteButton.disabled = false;
    voteMessage.textContent = "";
}


// --------------------------------------------------
// Fortschrittsanzeige
// --------------------------------------------------


function updateProgress(votesReceived) {
    const total = 15;
    const received = Math.min(Number(votesReceived) || 0, total);
    const percentage = received / total;

    progressCount.textContent = `${received}/${total}`;

    // Bierstand: von 0 bis 155 SVG-Einheiten
    const fillHeight = percentage * 155;
    const fillY = 190 - fillHeight;

    const beerFill = document.getElementById("beerFill");
    const beerFoam = document.getElementById("beerFoam");
    const beerSurface = document.getElementById("beerSurface");

    if (beerFill && beerFoam && beerSurface) {
        beerFill.setAttribute("y", fillY);

        beerFoam.setAttribute(
            "transform",
            `translate(0 ${fillY})`
        );

        beerSurface.setAttribute(
            "d",
            `M43 ${fillY} Q65 ${fillY - 6} 90 ${fillY} T137 ${fillY}`
        );
    }

    waitingMessage.textContent = received === total
        ? "Alle Stimmen sind eingegangen. Die Ergebnisse werden geladen ..."
        : `Noch ${total - received} ${total - received === 1 ? "Stimme" : "Stimmen"} fehlen.`;
}



// --------------------------------------------------
// Abstimmungsstatus prüfen
// --------------------------------------------------



async function showVotingState(round) {
    const { data: alreadyVoted, error } = await db.rpc("has_player_voted", {
        p_player_id: currentPlayer.id,
        p_round_id: round
    });

    if (error) {
        showMessage(
            gameMessage,
            "Dein Abstimmungsstatus konnte nicht geprüft werden: " + error.message
        );
        return;
    }

    if (alreadyVoted) {
        // Warteansicht nur dann einblenden, wenn sie noch nicht sichtbar ist.
        if (waitingSection.classList.contains("d-none")) {
            hideRoundSections();
            waitingSection.classList.remove("d-none");
        }
    } else {
        // Abstimmungsansicht nur beim Wechsel einblenden.
        // Eine bereits getroffene Auswahl bleibt dadurch erhalten.
        if (votingSection.classList.contains("d-none")) {
            hideRoundSections();
            selectedVoteId = null;
            submitVoteButton.disabled = true;

            document.querySelectorAll(".vote-option").forEach((button) => {
                button.classList.remove("selected");
            });

            votingSection.classList.remove("d-none");
        }
    }
}


// --------------------------------------------------
// Ergebnisse anzeigen
// --------------------------------------------------


function renderResults(result, round) {
    hideRoundSections();

    const correctPlayer = result.correct_player;

    if (correctPlayer) {
        correctPlayerNameElement.textContent = correctPlayer.name;

        correctPlayerNameElement.parentElement.querySelector("p").textContent =
            "Das gesuchte Lied gehört";
    } else {
        correctPlayerNameElement.textContent = "Niemand!";

        correctPlayerNameElement.parentElement.querySelector("p").textContent =
            "Niemand hat „Mein Lied“ gewählt";
    }

    resultSubtitle.textContent =
        `${result.votes_received} von 15 Stimmen wurden abgegeben.`;

    voteChart.innerHTML = "";

    const counts = result.vote_counts || [];

    const countByPlayer = new Map(
        counts.map((entry) => [Number(entry.player_id), Number(entry.votes)])
    );

    const chartRows = allPlayers.map((player) => ({
        name: player.name,
        votes: countByPlayer.get(Number(player.id)) || 0,
        isCorrect: Boolean(
            correctPlayer &&
            Number(player.id) === Number(correctPlayer.id)
        )
    }));

    chartRows.push({
        name: "♫ Mein Lied",
        votes: Number(result.mein_lied_votes) || 0,
        isCorrect: false
    });

    const maxVotes = Math.max(1, ...chartRows.map((row) => row.votes));

    chartRows.sort((a, b) => b.votes - a.votes);

    chartRows.forEach((row) => {
        const wrapper = document.createElement("div");

        wrapper.className = row.isCorrect
            ? "mb-3 p-2 rounded-3 border border-success bg-success bg-opacity-10"
            : "mb-3";

        const header = document.createElement("div");
        header.className = "d-flex justify-content-between align-items-center mb-1";

        const name = document.createElement("span");
        name.className = row.isCorrect
            ? "fw-bold text-success"
            : "";

        // Kein zusätzlicher Text hinter dem Namen
        name.textContent = row.name;

        const count = document.createElement("span");
        count.className = "text-secondary small";
        count.textContent =
            `${row.votes} ${row.votes === 1 ? "Stimme" : "Stimmen"}`;

        header.append(name, count);

        const track = document.createElement("div");
        track.className = "progress";
        track.style.height = "8px";
        track.style.backgroundColor = "#45404f";

        const bar = document.createElement("div");
        bar.className = "progress-bar";
        bar.style.width = `${(row.votes / maxVotes) * 100}%`;
        bar.classList.add(row.isCorrect ? "bg-success" : "bg-primary");

        track.appendChild(bar);
        wrapper.append(header, track);
        voteChart.appendChild(wrapper);
    });

    correctGuessers.innerHTML = "";

    const guessers = result.correct_guessers || [];

    if (guessers.length === 0) {
        const nobody = document.createElement("p");
        nobody.className = "text-secondary mb-0";
        nobody.textContent =
            "Niemand hat richtig geraten. Diese Runde bringt keine Punkte.";

        correctGuessers.appendChild(nobody);
    } else {
        guessers.forEach((name) => {
            const badge = document.createElement("span");
            badge.className = "badge bg-success me-2 mb-2 px-3 py-2";
            badge.textContent = name;
            correctGuessers.appendChild(badge);
        });
    }

    resultsSection.classList.remove("d-none");

    if (isAdmin()) {
        startRoundButton.textContent =
            round >= totalRounds ? "Spiel abschließen" : "Nächste Runde starten";

        startRoundButton.classList.remove("d-none");
    }
}



// --------------------------------------------------
// Rundenergebnisse laden
// --------------------------------------------------

async function loadRoundResults(round) {
    const { data, error } = await db.rpc("get_round_results", {
        p_round_id: round
    });

    if (error) {
        showMessage(
            gameMessage,
            "Ergebnisse konnten nicht geladen werden: " + error.message
        );
        return false;
    }

    if (!data) return false;

    if (data.status === "waiting") {
        updateProgress(data.votes_received);
        await showVotingState(round);
        return false;
    }

    if (data.status === "complete") {
        renderResults(data, round);
        return true;
    }

    return false;
}


// --------------------------------------------------
// Rangliste laden
// --------------------------------------------------

async function loadLeaderboard() {
    const { data, error } = await db.rpc("get_leaderboard");

    if (error) {
        showMessage(
            gameMessage,
            "Die Rangliste konnte nicht geladen werden: " + error.message
        );
        return;
    }

    leaderboardContent.innerHTML = "";

    data.forEach((player, index) => {
        const row = document.createElement("div");
        row.className =
            "d-flex justify-content-between align-items-center border-bottom border-secondary py-2";

        const left = document.createElement("div");
        left.className = "d-flex align-items-center gap-3";

        const rank = document.createElement("span");
        rank.className = "fw-bold text-primary";
        rank.style.minWidth = "28px";
        rank.textContent = `${index + 1}.`;

        const name = document.createElement("span");
        name.className =
            Number(player.player_id) === Number(currentPlayer.id)
                ? "fw-bold"
                : "";

        name.textContent = player.player_name;

        if (index === 0) {
            name.textContent += " ★";
        }

        const points = document.createElement("span");
        points.className = "badge bg-primary";
        points.textContent =
            `${player.points} ${player.points === 1 ? "Punkt" : "Punkte"}`;

        left.append(rank, name);
        row.append(left, points);

        leaderboardContent.appendChild(row);
    });

    leaderboardSection.classList.remove("d-none");
    leaderboardLoaded = true;
}


// --------------------------------------------------
// Spielstand laden
// --------------------------------------------------

async function loadGameState() {
    if (loadingState || !currentPlayer) return;

    loadingState = true;

    try {
        const { data, error } = await db
            .from("game_state")
            .select("current_round, total_rounds, status, test_mode")
            .eq("id", 1)
            .single();

        if (error) {
            showMessage(
                gameMessage,
                "Der Spielstand konnte nicht geladen werden: " + error.message
            );
            return;
        }

        currentRound = data.current_round;
        totalRounds = data.total_rounds;

        roundDisplay.textContent =
            `${data.current_round} / ${data.total_rounds}`;

        updateAdminMenuVisibility();
        updateAdminMenuForGameState(data.status, data.current_round);

        if (isAdmin()) {
            updateTestModeDisplay(Boolean(data.test_mode));
        }

        if (lastGameStatus !== data.status) {
            lastGameStatus = data.status;
        }

        if (data.status === "finished") {
            roundStatus.textContent = "Das Spiel ist beendet!";

            hideRoundSections();

            if (!leaderboardLoaded) {
                await loadLeaderboard();
            }

            return;
        }

        leaderboardSection.classList.add("d-none");
        leaderboardLoaded = false;

        if (data.status === "waiting") {
            roundStatus.textContent = "Das Spiel hat noch nicht begonnen.";
            hideRoundSections();
            return;
        }

        if (data.status === "active") {
            roundStatus.textContent =
                `Runde ${data.current_round} läuft.`;

            await loadRoundResults(data.current_round);
        }

    } finally {
        loadingState = false;
    }
}


// --------------------------------------------------
// Spieler anmelden
// --------------------------------------------------

function enterGame(player) {
    currentPlayer = player;

    localStorage.setItem("songQuizPlayer", JSON.stringify(player));

    currentPlayerName.textContent = player.name;

    joinSection.classList.add("d-none");

    const hero = $("heroSection");
    if (hero) hero.classList.add("d-none");

    gameSection.classList.remove("d-none");

    updateAdminMenuVisibility();
    loadGameState();
}

joinButton.addEventListener("click", async () => {
    const selectedId = playerName.value;

    if (!selectedId) {
        showMessage(message, "Bitte wähle zuerst deinen Namen aus.");
        return;
    }

    const { data, error } = await db
        .from("players")
        .select("id, name, role")
        .eq("id", Number(selectedId))
        .single();

    if (error || !data) {
        showMessage(
            message,
            "Dein Spielerprofil konnte nicht geladen werden."
        );
        return;
    }

    enterGame(data);
});


// --------------------------------------------------
// Admin-Menü öffnen und schließen
// --------------------------------------------------

adminMenuButton.addEventListener("click", () => {
    if (adminMenuOverlay.classList.contains("d-none")) {
        openAdminMenu();
    } else {
        closeAdminMenu();
    }
});

closeAdminMenuButton.addEventListener("click", closeAdminMenu);

adminMenuOverlay.addEventListener("click", event => {
    if (event.target === adminMenuOverlay) {
        closeAdminMenu();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeAdminMenu();
    }
});

adminCancelButton.addEventListener("click", cancelAdminConfirmation);


// --------------------------------------------------
// Admin-Aktionen: Bestätigung vorbereiten
// --------------------------------------------------

startRoundButton.addEventListener("click", () => {
    const firstRound = currentRound === 0;

    showAdminConfirmation(
        "start",
        firstRound ? "Erste Runde starten?" : "Nächste Runde starten?",
        firstRound
            ? "Damit beginnt das Spiel für alle Teilnehmer."
            : "Die nächste Runde wird für alle Teilnehmer freigeschaltet."
    );
});

resetRoundButton.addEventListener("click", () => {
    showAdminConfirmation(
        "reset",
        "Aktuelle Runde zurücksetzen?",
        "ACHTUNG: Alle Stimmen dieser Runde werden unwiderruflich gelöscht. Alle Spieler müssen erneut abstimmen."
    );
});

forceNextRoundButton.addEventListener("click", () => {
    showAdminConfirmation(
        "advance",
        "Nächste Runde erzwingen?",
        "ACHTUNG: Die aktuelle Runde wird sofort beendet, auch wenn noch Stimmen fehlen."
    );
});

finishGameButton.addEventListener("click", () => {
    showAdminConfirmation(
        "finish",
        "Spiel vorzeitig beenden?",
        "ACHTUNG: Das Spiel wird sofort beendet und die Rangliste angezeigt."
    );
});

restartGameButton.addEventListener("click", () => {
    showAdminConfirmation(
        "restart",
        "Gesamtes Spiel neu starten?",
        "ACHTUNG: Alle Stimmen und der Fortschritt aus allen 45 Runden werden gelöscht. Die Spielerliste bleibt erhalten."
    );
});


// --------------------------------------------------
// Admin-Aktionen: Ausführen
// --------------------------------------------------

adminExecuteButton.addEventListener("click", async () => {
    if (!isAdmin() || adminActionRunning || !pendingAdminAction) {
        return;
    }

    const action = pendingAdminAction;

    const functions = {
        start: "start_round",
        reset: "admin_reset_round",
        advance: "admin_advance_round",
        finish: "admin_finish_game",
        restart: "admin_restart_game"
    };

    const functionName = functions[action];

    if (!functionName) return;

    adminActionRunning = true;
    setAdminButtonsDisabled(true);

    adminExecuteButton.textContent = "Wird ausgeführt ...";
    showAdminMessage("Bitte warten ...", "info");

    const { data, error } = await db.rpc(functionName, {
        p_admin_player_id: currentPlayer.id
    });

    adminActionRunning = false;
    setAdminButtonsDisabled(false);

    if (error) {
        cancelAdminConfirmation();
        showAdminMessage(error.message, "danger");
        return;
    }

    pendingAdminAction = null;
    adminConfirmPanel.classList.add("d-none");

    if (action === "start") {
        showAdminMessage(
            data.status === "finished"
                ? "Alle 45 Runden sind abgeschlossen!"
                : `Runde ${data.current_round} wurde gestartet.`,
            "success"
        );
    }

    if (action === "reset") {
        showAdminMessage(
            `Runde ${data.round} wurde zurückgesetzt.`,
            "success"
        );
    }

    if (action === "advance") {
        showAdminMessage(
            `Runde ${data.current_round} wurde gestartet.`,
            "success"
        );
    }

    if (action === "finish") {
        leaderboardLoaded = false;
        showAdminMessage("Das Spiel wurde beendet.", "success");
    }

    if (action === "restart") {
        leaderboardLoaded = false;
        leaderboardContent.innerHTML = "";
        hideRoundSections();
        leaderboardSection.classList.add("d-none");
        lastGameStatus = null;

        showAdminMessage(
            "Das Spiel wurde vollständig zurückgesetzt.",
            "success"
        );
    }

    await loadGameState();
});


// --------------------------------------------------
// Abstimmung abgeben
// --------------------------------------------------

submitVoteButton.addEventListener("click", async () => {
    if (!currentPlayer || !currentRound || selectedVoteId === null) {
        return;
    }

    submitVoteButton.disabled = true;

    showMessage(
        voteMessage,
        "Deine Stimme wird gespeichert ...",
        "info"
    );

    const selectedPlayerId = selectedVoteId === "mein-lied"
        ? null
        : Number(selectedVoteId);

    const { data, error } = await db.rpc("submit_vote", {
        p_voter_player_id: currentPlayer.id,
        p_selected_player_id: selectedPlayerId
    });

    if (error) {
        submitVoteButton.disabled = false;
        showMessage(voteMessage, error.message);
        return;
    }

    updateProgress(data.votes_received || 0);

    hideRoundSections();
    waitingSection.classList.remove("d-none");

    if (data.status === "complete") {
        await loadRoundResults(currentRound);
    }
});


// --------------------------------------------------
// Initialisierung
// --------------------------------------------------

loadPlayers();

setInterval(() => {
    if (currentPlayer) {
        loadGameState();
    }
}, 1000);


