let activeSection = "vote";
let coffeeItems = [];
let recentEvents = [];

function el(id) {
  return document.getElementById(id);
}

window.switchSection = function (sectionName) {
  if (sectionName === "add") {
    activeSection = "add";
  } else if (sectionName === "activity") {
    activeSection = "activity";
  } else {
    activeSection = "vote";
  }

  el("tabVoteBtn").classList.toggle("active", activeSection === "vote");
  el("tabAddBtn").classList.toggle("active", activeSection === "add");
  el("tabLogBtn").classList.toggle("active", activeSection === "activity");

  el("sectionVote").classList.toggle("hidden", activeSection !== "vote");
  el("sectionAdd").classList.toggle("hidden", activeSection !== "add");
  el("sectionActivity").classList.toggle("hidden", activeSection !== "activity");

  if (activeSection === "vote") {
    loadCoffees();
  } else if (activeSection === "activity") {
    renderActivityLog();
  }
};

window.quickFilterTop = function () {
  window.switchSection("vote");
  el("searchInput").value = "";
  el("roastFilter").value = "all";
  el("sortSelect").value = "votes";
  loadCoffees();
  setToast("Showing #1 Top Pick first by highest votes.");
};

window.resetAllFilters = function () {
  window.switchSection("vote");
  el("searchInput").value = "";
  el("roastFilter").value = "all";
  el("sortSelect").value = "votes";
  loadCoffees();
  setToast("Filters reset.");
};

function setToast(msg, isError = false) {
  const banner = el("toastBanner");
  banner.textContent = msg;
  banner.className = isError ? "toast-line error" : "toast-line";
  el("footerStatusText").textContent = msg || "Connected to Flask & SQLite (coffee_votes.db)";
}

function renderMetrics(stats) {
  if (!stats) return;
  el("metricTotalVotes").textContent = String(stats.total_votes ?? 0);
  el("metricTotalItems").textContent = String(stats.total_items ?? 0);
  const leaderLabel =
    stats.leader_name && stats.leader_name !== "None"
      ? `${stats.leader_name} (${stats.leader_votes})`
      : "—";
  el("metricLeader").textContent = leaderLabel;
}

function renderActivityLog() {
  const list = el("activityList");
  list.innerHTML = "";
  el("logBadgeCount").textContent = String(recentEvents.length);

  if (!recentEvents.length) {
    const p = document.createElement("p");
    p.className = "empty-msg";
    p.textContent = "No vote events recorded yet. Click + Vote on any coffee card.";
    list.appendChild(p);
    return;
  }

  recentEvents.forEach((ev) => {
    const row = document.createElement("div");
    row.className = "activity-row";

    const main = document.createElement("span");
    main.className = "activity-main";
    main.textContent = `Voted +1 for ${ev.coffee_name} → ${ev.votes_after} total votes`;

    const meta = document.createElement("span");
    meta.className = "activity-meta";
    meta.textContent = ev.recorded_at || "";

    row.appendChild(main);
    row.appendChild(meta);
    list.appendChild(row);
  });
}

function renderCoffeeCards(highlightId = null) {
  const container = el("coffeeList");
  container.innerHTML = "";

  if (!coffeeItems.length) {
    const p = document.createElement("p");
    p.className = "empty-msg";
    p.textContent = "No matching coffee blends found. Try clearing filters or add a new coffee.";
    container.appendChild(p);
    return;
  }

  const sortMode = el("sortSelect").value;

  coffeeItems.forEach((item, idx) => {
    const card = document.createElement("article");
    const isTopRanked = sortMode === "votes" && idx === 0;
    card.className = isTopRanked ? "coffee-item top-rank" : "coffee-item";

    const topRow = document.createElement("div");
    topRow.className = "item-top";

    const titleBlock = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.className = "coffee-title";
    h3.textContent = item.name;

    const tags = document.createElement("div");
    tags.className = "tag-row";

    const roastChip = document.createElement("span");
    roastChip.className = "chip-tag";
    roastChip.textContent = item.roast_level;

    const brewChip = document.createElement("span");
    brewChip.className = "chip-tag";
    brewChip.textContent = item.brew_method;

    tags.appendChild(roastChip);
    tags.appendChild(brewChip);
    titleBlock.appendChild(h3);
    titleBlock.appendChild(tags);

    const rankBadge = document.createElement("span");
    rankBadge.className = "rank-pill";
    rankBadge.textContent = isTopRanked ? "#1 Top Pick" : `#${idx + 1}`;

    topRow.appendChild(titleBlock);
    topRow.appendChild(rankBadge);

    const notesP = document.createElement("p");
    notesP.className = "coffee-notes";
    notesP.textContent = item.notes;

    const bottomRow = document.createElement("div");
    bottomRow.className = "item-bottom";

    const voteInfo = document.createElement("div");
    voteInfo.className = "vote-readout";

    const countSpan = document.createElement("span");
    countSpan.className = item.id === highlightId ? "vote-number bumped" : "vote-number";
    countSpan.textContent = `${item.votes} ${item.votes === 1 ? "Vote" : "Votes"}`;

    const subSpan = document.createElement("span");
    subSpan.className = "vote-sub";
    subSpan.textContent = item.updated_at ? `Updated ${item.updated_at}` : "Saved in SQLite";

    voteInfo.appendChild(countSpan);
    voteInfo.appendChild(subSpan);

    const voteBtn = document.createElement("button");
    voteBtn.type = "button";
    voteBtn.className = "vote-btn";
    voteBtn.textContent = "+ Vote";
    voteBtn.addEventListener("click", () => handleVote(item.id, voteBtn));

    bottomRow.appendChild(voteInfo);
    bottomRow.appendChild(voteBtn);

    card.appendChild(topRow);
    card.appendChild(notesP);
    card.appendChild(bottomRow);
    container.appendChild(card);
  });
}

async function loadCoffees(highlightId = null) {
  const params = new URLSearchParams({
    search: el("searchInput").value.trim(),
    roast: el("roastFilter").value,
    sort: el("sortSelect").value,
  });

  try {
    const res = await fetch(`/api/coffees?${params.toString()}`);
    const data = await res.json();
    if (res.ok && data.ok) {
      coffeeItems = data.coffees || [];
      recentEvents = data.recent_events || [];
      el("logBadgeCount").textContent = String(recentEvents.length);
      renderMetrics(data.stats);
      renderCoffeeCards(highlightId);
      if (activeSection === "activity") {
        renderActivityLog();
      }
    } else {
      setToast("Could not load coffee items.", true);
    }
  } catch (err) {
    setToast("Unable to connect to Flask backend.", true);
  }
}

async function handleVote(coffeeId, buttonEl) {
  buttonEl.disabled = true;
  const params = new URLSearchParams({
    search: el("searchInput").value.trim(),
    roast: el("roastFilter").value,
    sort: el("sortSelect").value,
  });

  try {
    const res = await fetch(`/api/coffees/${coffeeId}/vote?${params.toString()}`, {
      method: "POST",
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      recentEvents = data.recent_events || recentEvents;
      el("logBadgeCount").textContent = String(recentEvents.length);
      setToast(data.message || "Vote saved to database!");
      await loadCoffees(coffeeId);
    } else {
      setToast(data.error || "Could not record vote.", true);
    }
  } catch (err) {
    setToast("Network error while saving vote.", true);
  } finally {
    buttonEl.disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  el("searchInput").addEventListener("input", () => loadCoffees());
  el("roastFilter").addEventListener("change", () => loadCoffees());
  el("sortSelect").addEventListener("change", () => loadCoffees());

  el("addCoffeeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    el("errCoffeeName").textContent = "";
    el("errCoffeeNotes").textContent = "";
    el("addStatusText").textContent = "";

    const payload = {
      name: el("coffeeNameInput").value.trim(),
      roast_level: el("roastSelect").value,
      brew_method: el("brewInput").value.trim(),
      notes: el("coffeeNotesInput").value.trim(),
    };

    const btn = el("createCoffeeBtn");
    btn.disabled = true;
    btn.textContent = "Saving...";

    try {
      const res = await fetch("/api/coffees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        if (data.fields) {
          el("errCoffeeName").textContent = data.fields.name || "";
          el("errCoffeeNotes").textContent = data.fields.notes || "";
        }
        el("addStatusText").textContent = data.error || "Please complete required fields.";
        el("addStatusText").className = "toast-line error";
        return;
      }

      el("addCoffeeForm").reset();
      el("addStatusText").textContent = data.message || "Coffee added!";
      el("addStatusText").className = "toast-line";
      window.switchSection("vote");
      setToast(data.message || "Coffee added to database!");
    } catch (err) {
      el("addStatusText").textContent = "Unable to connect to Flask server.";
      el("addStatusText").className = "toast-line error";
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Coffee Item";
    }
  });

  loadCoffees();
});
