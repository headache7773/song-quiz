
const db = window.supabaseClient;

const playerName = document.getElementById("playerName");
const joinButton = document.getElementById("joinButton");
const message = document.getElementById("message");

const joinSection = document.getElementById("joinSection");
const gameSection = document.getElementById("gameSection");
const currentPlayerName = document.getElementById("currentPlayerName");

const roundDisplay = document.getElementById("roundDisplay");
const roundStatus = document.getElementById("roundStatus");
const startRoundButton = document.getElementById("startRoundButton");
const gameMessage = document.getElementById("gameMessage");

const votingSection = document.getElementById("votingSection");
const waitingSection = document.getElementById("waitingSection");
const voteChoice = document.getElementById("voteChoice");
const submitVoteButton = document.getElementById("submitVoteButton");
const voteMessage = document.getElementById("voteMessage");

const resultsSection = document.getElementById("resultsSection");
const resultSubtitle = document.getElementById("resultSubtitle");
const correctPlayerName = document.getElementById("correctPlayerName");
const voteChart = document.getElementById("voteChart");
const correctGuessers = document.getElementById("correctGuessers");

let currentPlayer = null;
let currentRound = 0;
let allPlayers = [];
let loadingState = false;
let displayedResultRound = null;

function showMessage(element, text, type = "danger") {
    element.textContent = text;
    element.className = `small mt-3 mb-0 text-${type}`;
}

async function loadPlayers() {
    playerName.innerHTML = '<option value="">Spielerliste wird geladen ...</option>';
    playerName.disabled = true;

    const { data, error } = await db
        .from("players")
        .select("id, name, role")
        .order("name");

    if (error) {
        playerName.innerHTML = '<option value="">Fehler beim Laden</option>';
        showMessage(message, "Die Spielerliste konnte nicht geladen werden: " + error.message);
        return;
    }

    allPlayers = data;

    playerName.innerHTML = '<option value="">Bitte auswählen ...</option>';
    voteChoice.innerHTML = '<option value="">Bitte auswählen ...</option>';

    data.forEach((player) => {
        const joinOption = document.createElement("option");
        joinOption.value = player.id;
        joinOption.textContent = player.name;
        playerName.appendChild(joinOption);

        const voteOption = document.createElement("option");
        voteOption.value = player.id;
        voteOption.textContent = player.name;
        voteChoice.appendChild(voteOption);
    });

    const meinLiedOption = document.createElement("option");
    meinLiedOption.value = "mein-lied";
    meinLiedOption.textContent = "♫ Mein Lied";
    voteChoice.appendChild(meinLiedOption);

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
}

function hideRoundSections() {
    votingSection.classList.add("d-none");
    waitingSection.classList.add("d-none");
    resultsSection.classList.add("d-none");
}

function showVotingState(round) {
    hideRoundSections();

    const alreadyVoted = localStorage.getItem(
        `songQuizVoted_${currentPlayer.id}_${round}`
    );

    if (alreadyVoted === "true") {
        waitingSection.classList.remove("d-none");
    } else {
        votingSection.classList.remove("d-none");
    }
}

function renderResults(result, round) {
    displayedResultRound = round;
    hideRoundSections();

    const correctPlayer = result.correct_player;

    if (!correctPlayer) {
        showMessage(gameMessage, "Die Ergebnisse konnten nicht vollständig geladen werden.");
        return;
    }

    correctPlayerName.textContent = correctPlayer.name;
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
        isCorrect: Number(player.id) === Number(correctPlayer.id)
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
        wrapper.className = "mb-3";

        const header = document.createElement("div");
        header.className = "d-flex justify-content-between align-items-center mb-1";

        const name = document.createElement("span");
        name.className = row.isCorrect ? "fw-bold text-primary" : "";
        name.textContent = row.name + (row.isCorrect ? "  ← Gesuchte Person" : "");

        const count = document.createElement("span");
        count.className = "text-secondary small";
        count.textContent = `${row.votes} ${row.votes === 1 ? "Stimme" : "Stimmen"}`;

        header.append(name, count);

        const track = document.createElement("div");
        track.className = "progress";
        track.style.height = "12px";
        track.style.backgroundColor = "#45404f";

        const bar = document.createElement("div");
        bar.className = "progress-bar";
        bar.style.width = `${(row.votes / maxVotes) * 100}%`;

        if (row.isCorrect) {
            bar.classList.add("bg-success");
        } else {
            bar.classList.add("bg-primary");
        }

        track.appendChild(bar);
        wrapper.append(header, track);
        voteChart.appendChild(wrapper);
    });

    correctGuessers.innerHTML = "";

    const guessers = result.correct_guessers || [];

    if (guessers.length === 0) {
        const nobody = document.createElement("p");
        nobody.className = "text-secondary mb-0";
        nobody.textContent = "Niemand hat richtig geraten.";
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

    if (currentPlayer.role === "admin") {
        startRoundButton.textContent =
            round >= 45 ? "Spiel abschließen" : "Nächste Runde starten";
        startRoundButton.classList.remove("d-none");
    }
}

async function loadRoundResults(round) {
    const { data, error } = await db.rpc("get_round_results", {
        p_round_id: round
    });

    if (error) {
        showMessage(gameMessage, "Ergebnisse konnten nicht geladen werden: " + error.message);
        return false;
    }

    if (!data || data.status === "waiting") {
        return false;
    }

    if (data.status === "invalid_answer") {
        showMessage(gameMessage, "In dieser Runde wurde keine gültige Antwort abgegeben.");
        return false;
    }

    if (data.status === "complete") {
        renderResults(data, round);
        return true;
    }

    return false;
}

async function loadGameState() {
    if (loadingState || !currentPlayer) {
        return;
    }

    loadingState = true;

    try {
        const { data, error } = await db
            .from("game_state")
            .select("current_round, total_rounds, status")
            .eq("id", 1)
            .single();

        if (error) {
            showMessage(gameMessage, "Der Spielstand konnte nicht geladen werden: " + error.message);
            return;
        }

        currentRound = data.current_round;
        roundDisplay.textContent = `${data.current_round} / ${data.total_rounds}`;

        startRoundButton.classList.add("d-none");

        if (data.status === "finished") {
            roundStatus.textContent = "Das Spiel ist beendet!";
            hideRoundSections();
            return;
        }

        if (data.status === "waiting") {
            roundStatus.textContent = "Das Spiel hat noch nicht begonnen.";
            hideRoundSections();

            if (currentPlayer.role === "admin") {
                startRoundButton.textContent = "Erste Runde starten";
                startRoundButton.classList.remove("d-none");
            }

            return;
        }

        if (data.status === "active") {
            roundStatus.textContent = `Runde ${data.current_round} läuft.`;

            const complete = await loadRoundResults(data.current_round);

            if (!complete) {
                displayedResultRound = null;
                showVotingState(data.current_round);
            }
        }
    } finally {
        loadingState = false;
    }
}

function enterGame(player) {
    currentPlayer = player;

    localStorage.setItem("songQuizPlayer", JSON.stringify(player));

    currentPlayerName.textContent = player.name;
    joinSection.classList.add("d-none");
    gameSection.classList.remove("d-none");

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
        showMessage(message, "Dein Spielerprofil konnte nicht geladen werden.");
        return;
    }

    enterGame(data);
});

startRoundButton.addEventListener("click", async () => {
    if (!currentPlayer || currentPlayer.role !== "admin") {
        return;
    }

    startRoundButton.disabled = true;
    showMessage(gameMessage, "Die Runde wird gestartet ...", "info");

    const { data, error } = await db.rpc("start_round", {
        p_admin_player_id: currentPlayer.id
    });

    startRoundButton.disabled = false;

    if (error) {
        showMessage(gameMessage, error.message);
        return;
    }

    if (data.status === "finished") {
        showMessage(gameMessage, "Alle 45 Runden sind abgeschlossen!", "success");
    } else {
        showMessage(gameMessage, `Runde ${data.current_round} wurde gestartet.`, "success");
    }

    displayedResultRound = null;
    await loadGameState();
});

submitVoteButton.addEventListener("click", async () => {
    if (!currentPlayer || !currentRound) {
        return;
    }

    if (!voteChoice.value) {
        showMessage(voteMessage, "Bitte wähle zuerst eine Antwort aus.");
        return;
    }

    submitVoteButton.disabled = true;
    showMessage(voteMessage, "Deine Stimme wird gespeichert ...", "info");

    const selectedPlayerId = voteChoice.value === "mein-lied"
        ? null
        : Number(voteChoice.value);

    const { data, error } = await db.rpc("submit_vote", {
        p_voter_player_id: currentPlayer.id,
        p_selected_player_id: selectedPlayerId
    });

    submitVoteButton.disabled = false;

    if (error) {
        showMessage(voteMessage, error.message);
        return;
    }

    localStorage.setItem(
        `songQuizVoted_${currentPlayer.id}_${currentRound}`,
        "true"
    );

    votingSection.classList.add("d-none");
    waitingSection.classList.remove("d-none");

    if (data && data.status === "complete") {
        await loadRoundResults(currentRound);
    }
});

loadPlayers();

setInterval(() => {
    if (currentPlayer) {
        loadGameState();
    }
}, 3000);

