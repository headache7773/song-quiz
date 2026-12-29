```javascript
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
}


// --------------------------------------------------
// Abstimmungsstatus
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
        if (waitingSection.classList.contains("d-none")) {
            hideRoundSections();
            waitingSection.classList.remove("d-none");
        }
    } else {
        if (votingSection.classList.contains("d-none")) {
            hideRoundSections();
            selectedVoteId = null;
            submitVoteButton.disabled = true;

            document.querySelectorAll(".vote-option").forEach(button => {
                button.classList.remove("selected");
            });

            votingSection.classList.remove("d-none");
        }
    }
}


// --------------------------------------------------
// Fortschrittsanzeige: Bierglas
// --------------------------------------------------

function updateProgress(votesReceived) {
    const total = 15;
    const received = Math.min(Number(votesReceived) || 0, total);
    const percentage = received / total;

    progressCount.textContent = `${received}/${total}`;

    const fillHeight = percentage * 155;
    const fillY = 190 - fillHeight;

    const beerFill = document.getElementById("beerFill");
    const beerFoam = document.getElementById("beerFoam");
    const beerSurface = document.getElementById("beerSurface");

    if (beerFill && beerFoam && beerSurface) {
        beerFill.setAttribute("y", fillY);
        beerFoam.setAttribute("transform", `translate(0 ${fillY})`);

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
// Ergebnisse anzeigen
// --------------------------------------------------

function renderResults(data, round) {
    hideRoundSections();

    resultSubtitle.textContent = `Ergebnisse aus Runde ${round}`;

    if (data.correct_player) {
        correctPlayerNameElement.textContent =
            data.correct_player.player_name;
        correctPlayerNameElement.classList.remove("d-none");
    } else {
        correctPlayerNameElement.textContent =
            "Niemand hat „Mein Lied“ gewählt.";
        correctPlayerNameElement.classList.remove("d-none");
    }

    voteChart.innerHTML = "";

    const results = data.vote_counts || [];
    const maxVotes = Math.max(
        1,
        ...results.map(item => Number(item.vote_count) || 0)
    );

    results.forEach(item => {
        const row = document.createElement("div");
        row.className = "result-row mb-2";

        const label = document.createElement("div");
        label.className = "d-flex justify-content-between small mb-1";

        const name = document.createElement("span");
        name.textContent = item.player_name;

        const count = document.createElement("span");
        count.textContent = item.vote_count;

        label.append(name, count);

        const barBackground = document.createElement("div");
        barBackground.className = "progress";

        const bar = document.createElement("div");
        bar.className = "progress-bar";

        bar.style.width =
            `${(Number(item.vote_count) / maxVotes) * 100}%`;

        if (
            data.correct_player &&
            Number(item.player_id) === Number(data.correct_player.player_id)
        ) {
            bar.classList.add("bg-success");
            name.classList.add("text-success", "fw-bold");
        }

        barBackground.appendChild(bar);
        row.append(label, barBackground);
        voteChart.appendChild(row);
    });

    correctGuessers.innerHTML = "";

    const guessers = data.correct_guessers || [];

    if (guessers.length === 0) {
        correctGuessers.textContent =
            "Niemand hat die richtige Person erraten.";
    } else {
        const heading = document.createElement("div");
        heading.className = "fw-bold mb-2";
        heading.textContent = "Richtig geraten:";

        correctGuessers.appendChild(heading);

        const names = document.createElement("div");
        names.className = "d-flex flex-wrap gap-2";

        guessers.forEach(player => {
            const badge = document.createElement("span");
            badge.className = "badge bg-success";
            badge.textContent = player.player_name;
            names.appendChild(badge);
        });

        correctGuessers.appendChild(names);
    }

    resultsSection.classList.remove("d-none");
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
    showAdminConfirmation("start");
});

resetRoundButton.addEventListener("click", () => {
    showAdminConfirmation("reset");
});

forceNextRoundButton.addEventListener("click", () => {
    showAdminConfirmation("advance");
});

finishGameButton.addEventListener("click", () => {
    showAdminConfirmation("finish");
});

restartGameButton.addEventListener("click", () => {
    showAdminConfirmation("restart");
});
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
    showAdminConfirmation("start");
});

resetRoundButton.addEventListener("click", () => {
    showAdminConfirmation("reset");
});

forceNextRoundButton.addEventListener("click", () => {
    showAdminConfirmation("advance");
});

finishGameButton.addEventListener("click", () => {
    showAdminConfirmation("finish");
});

restartGameButton.addEventListener("click", () => {
    showAdminConfirmation("restart");
});


// --------------------------------------------------
// Admin-Aktionen: Ausführen
// --------------------------------------------------

async function executeAdminAction(action) {
    if (!isAdmin() || adminActionRunning) {
        return;
    }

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
}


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
