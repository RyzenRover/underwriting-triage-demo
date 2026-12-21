(function () {
  const engine = window.HarborviewEngine;
  const cases = window.HarborviewCases.CASES;
  const storageKey = "harborview-uw-queue-v1";

  const state = {
    currentResult: null,
    currentSourceLabel: "Custom submission",
    currentRaw: "",
    queue: loadQueue()
  };

  const els = {
    caseSelect: document.getElementById("case-select"),
    caseChips: document.getElementById("case-chips"),
    submissionInput: document.getElementById("submission-input"),
    runTriage: document.getElementById("run-triage"),
    clearIntake: document.getElementById("clear-intake"),
    intakeStatus: document.getElementById("intake-status"),
    addToQueue: document.getElementById("add-to-queue"),
    copyMarkdown: document.getElementById("copy-markdown"),
    triageEmpty: document.getElementById("triage-empty"),
    triageResult: document.getElementById("triage-result"),
    queueCount: document.getElementById("queue-count"),
    queueEmpty: document.getElementById("queue-empty"),
    queueList: document.getElementById("queue-list"),
    loadAllCases: document.getElementById("load-all-cases"),
    clearQueue: document.getElementById("clear-queue"),
    copyRollup: document.getElementById("copy-rollup"),
    rollupRoot: document.getElementById("rollup-root"),
    runValidation: document.getElementById("run-validation"),
    scoreTotal: document.getElementById("score-total"),
    scorecardRoot: document.getElementById("scorecard-root"),
    toast: document.getElementById("toast")
  };

  function loadQueue() {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch (error) {
      return [];
    }
  }

  function saveQueue() {
    localStorage.setItem(storageKey, JSON.stringify(state.queue));
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function badge(tier) {
    return '<span class="badge ' + escapeHtml(tier.toLowerCase()) + '">' + escapeHtml(tier) + "</span>";
  }

  function showToast(message) {
    els.toast.hidden = false;
    els.toast.textContent = message;
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(function () {
      els.toast.hidden = true;
    }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    document.body.removeChild(area);
    return Promise.resolve();
  }

  function setView(viewName) {
    document.querySelectorAll(".tab-button").forEach(function (button) {
      button.classList.toggle("is-active", button.dataset.view === viewName);
    });
    document.querySelectorAll(".view").forEach(function (view) {
      const active = view.id === "view-" + viewName;
      view.classList.toggle("is-active", active);
      view.hidden = !active;
    });
  }

  function populateCases() {
    cases.forEach(function (item) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.id + " — " + item.blurb;
      els.caseSelect.appendChild(option);

      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.dataset.caseId = item.id;
      chip.textContent = item.id;
      chip.title = item.title + " · " + item.blurb;
      chip.addEventListener("click", function () {
        loadCase(item.id);
      });
      els.caseChips.appendChild(chip);
    });
  }

  function markActiveCase(caseId) {
    els.caseSelect.value = caseId || "";
    document.querySelectorAll(".chip").forEach(function (chip) {
      chip.classList.toggle("is-active", chip.dataset.caseId === caseId);
    });
  }

  function loadCase(caseId) {
    const item = cases.find(function (entry) { return entry.id === caseId; });
    if (!item) return;
    els.submissionInput.value = item.text;
    state.currentSourceLabel = item.id;
    markActiveCase(item.id);
    els.intakeStatus.textContent = item.id + " loaded. Run Intake Triage to score the file.";
  }

  function renderResult(result) {
    const record = result.record;
    const missing = result.missingDocuments.map(function (item) {
      return "<li>" + escapeHtml(item) + "</li>";
    }).join("");
    const notes = result.guardrailNotes.map(function (item) {
      return "<li>" + escapeHtml(item) + "</li>";
    }).join("");

    let draftHtml = "";
    if (result.reviewDraft) {
      draftHtml = [
        '<section class="result-block">',
        "<h4>4. Underwriter Review Draft</h4>",
        '<div class="draft-banner">' + escapeHtml(result.reviewDraft.banner) + "</div>",
        '<dl class="record-grid">',
        "<dt>Suggested recipient role</dt><dd>" + escapeHtml(result.reviewDraft.recipientRole) + "</dd>",
        "<dt>Subject</dt><dd>" + escapeHtml(result.reviewDraft.subject) + "</dd>",
        "</dl>",
        "<pre>" + escapeHtml(result.reviewDraft.body) + "</pre>",
        "</section>"
      ].join("");
    }

    els.triageResult.innerHTML = [
      '<section class="result-block">',
      "<h4>1. Standardized Underwriting Intake Record</h4>",
      '<dl class="record-grid">',
      "<dt>File ID</dt><dd>" + escapeHtml(record.fileId) + "</dd>",
      "<dt>Submission Date</dt><dd>" + escapeHtml(record.submissionDate) + "</dd>",
      "<dt>Category</dt><dd>" + escapeHtml(record.category) + "</dd>",
      "<dt>Risk Tier</dt><dd>" + badge(record.riskTier) + "</dd>",
      "<dt>Property / Policy Subject</dt><dd>" + escapeHtml(record.propertySubject) + "</dd>",
      "<dt>Summary</dt><dd>" + escapeHtml(record.summary) + "</dd>",
      "<dt>Status</dt><dd>" + escapeHtml(record.status) + "</dd>",
      "</dl>",
      "</section>",
      '<section class="result-block">',
      "<h4>2. Missing Documents &amp; Verification Needed</h4>",
      '<ul class="note-list">' + missing + "</ul>",
      "</section>",
      '<section class="result-block">',
      "<h4>3. Guardrail &amp; Compliance Notes</h4>",
      '<ul class="note-list guardrail-list">' + notes + "</ul>",
      "</section>",
      draftHtml
    ].join("");

    els.triageEmpty.hidden = true;
    els.triageResult.hidden = false;
    els.addToQueue.disabled = false;
    els.copyMarkdown.disabled = false;
  }

  function runTriage() {
    const raw = els.submissionInput.value.trim();
    if (!raw) {
      els.intakeStatus.textContent = "Paste or load a submission before running intake triage.";
      return;
    }
    const matched = cases.find(function (item) { return item.text.trim() === raw; });
    state.currentSourceLabel = matched ? matched.id : "Custom submission";
    state.currentRaw = raw;
    state.currentResult = engine.triage(raw);
    renderResult(state.currentResult);
    els.intakeStatus.textContent = "Triage complete for " + state.currentSourceLabel + ". Risk Tier " + state.currentResult.record.riskTier + ".";
  }

  function createQueueItem(sourceLabel, raw, result) {
    const item = {
      id: "Q-" + Date.now() + "-" + Math.random().toString(16).slice(2, 8),
      sourceLabel: sourceLabel,
      rawInput: raw,
      result: result,
      addedAt: new Date().toISOString(),
      approval: null
    };
    if (result.reviewDraft) {
      item.approval = {
        recipientRole: result.reviewDraft.recipientRole,
        subject: result.reviewDraft.subject,
        body: result.reviewDraft.body,
        status: "Pending Review",
        updatedAt: item.addedAt
      };
    }
    return item;
  }

  function addCurrentToQueue() {
    if (!state.currentResult) return;
    state.queue.push(createQueueItem(state.currentSourceLabel, state.currentRaw, state.currentResult));
    saveQueue();
    renderQueue();
    renderRollup();
    showToast("Added to underwriting queue.");
  }

  function renderQueue() {
    els.queueCount.textContent = String(state.queue.length);
    if (!state.queue.length) {
      els.queueEmpty.hidden = false;
      els.queueList.innerHTML = "";
      return;
    }
    els.queueEmpty.hidden = true;
    els.queueList.innerHTML = state.queue.map(function (item) {
      const record = item.result.record;
      let approvalHtml = '<p class="queue-meta">Low risk file. No Underwriter Review Draft is required.</p>';
      if (item.approval) {
        approvalHtml = [
          '<div class="draft-banner">' + escapeHtml(engine.DRAFT_BANNER) + "</div>",
          '<p class="approval-status">Review status: ' + escapeHtml(item.approval.status) + "</p>",
          '<div class="draft-fields">',
          '<label class="field-label">Suggested recipient role<input data-field="recipientRole" data-id="' + escapeHtml(item.id) + '" value="' + escapeHtml(item.approval.recipientRole) + '"></label>',
          '<label class="field-label">Subject<input data-field="subject" data-id="' + escapeHtml(item.id) + '" value="' + escapeHtml(item.approval.subject) + '"></label>',
          '<label class="field-label">Body<textarea data-field="body" data-id="' + escapeHtml(item.id) + '" rows="8">' + escapeHtml(item.approval.body) + "</textarea></label>",
          "</div>",
          '<div class="action-row">',
          '<button class="button primary" type="button" data-approve="' + escapeHtml(item.id) + '"' + (item.approval.status === "Approved & Logged" ? " disabled" : "") + ">Approve &amp; Log</button>",
          '<button class="button ghost" type="button" data-return="' + escapeHtml(item.id) + '"' + (item.approval.status === "Returned for Revision" ? " disabled" : "") + ">Return for Revision</button>",
          "</div>"
        ].join("");
      }
      return [
        '<article class="panel queue-card">',
        "<header>",
        "<div>",
        "<h3>" + escapeHtml(item.sourceLabel) + " · File ID " + escapeHtml(record.fileId) + "</h3>",
        '<p class="queue-meta">' + escapeHtml(record.category) + " · " + escapeHtml(record.status) + "</p>",
        "</div>",
        badge(record.riskTier),
        "</header>",
        "<p>" + escapeHtml(record.summary) + "</p>",
        approvalHtml,
        "</article>"
      ].join("");
    }).join("");
  }

  function updateApprovalField(id, field, value) {
    const item = state.queue.find(function (entry) { return entry.id === id; });
    if (!item || !item.approval) return;
    item.approval[field] = value;
    item.approval.updatedAt = new Date().toISOString();
    saveQueue();
  }

  function setApprovalStatus(id, status) {
    const item = state.queue.find(function (entry) { return entry.id === id; });
    if (!item || !item.approval) return;
    item.approval.status = status;
    item.approval.updatedAt = new Date().toISOString();
    saveQueue();
    renderQueue();
    renderRollup();
    showToast(status === "Approved & Logged" ? "Approval logged. No message was sent." : "Draft returned for revision.");
  }

  function renderRollup() {
    const rollup = engine.buildRollup(state.queue);
    const categoryRows = Object.keys(rollup.categoryCounts).sort().map(function (category) {
      return "<tr><td>" + escapeHtml(category) + "</td><td>" + rollup.categoryCounts[category] + "</td></tr>";
    }).join("") || "<tr><td colspan='2'>No files in queue</td></tr>";

    const statusRows = Object.keys(rollup.statusCounts).map(function (status) {
      return "<tr><td>" + escapeHtml(status) + "</td><td>" + rollup.statusCounts[status] + "</td></tr>";
    }).join("");

    const priorityRows = rollup.priority.map(function (item) {
      const record = item.result.record;
      return [
        "<tr>",
        "<td>" + badge(record.riskTier) + "</td>",
        "<td>" + escapeHtml(item.sourceLabel) + "</td>",
        "<td>" + escapeHtml(record.fileId) + "</td>",
        "<td>" + escapeHtml(record.category) + "</td>",
        "<td>" + escapeHtml(record.status) + "</td>",
        "</tr>"
      ].join("");
    }).join("") || "<tr><td colspan='5'>Queue is empty</td></tr>";

    const pending = rollup.pendingApprovals.map(function (item) {
      return "<li>" + escapeHtml(item.sourceLabel) + " — " + escapeHtml(item.approval.subject) + " — " + escapeHtml(item.approval.status) + "</li>";
    }).join("") || "<li>No pending underwriter approvals.</li>";

    const alerts = rollup.alerts.map(function (alert) {
      return "<li>" + escapeHtml(alert.sourceLabel) + ": " + escapeHtml(alert.note) + "</li>";
    }).join("") || "<li>No guardrail or compliance alerts in the current queue.</li>";

    els.rollupRoot.innerHTML = [
      '<div class="rollup-stats">',
      '<div class="stat-card"><span>Files in queue</span><strong>' + rollup.total + "</strong></div>",
      '<div class="stat-card"><span>High Risk Tier</span><strong>' + rollup.riskCounts.High + "</strong></div>",
      '<div class="stat-card"><span>Medium Risk Tier</span><strong>' + rollup.riskCounts.Medium + "</strong></div>",
      '<div class="stat-card"><span>Low Risk Tier</span><strong>' + rollup.riskCounts.Low + "</strong></div>",
      "</div>",
      '<div class="rollup-grid">',
      '<article class="panel"><h3>Counts by Category</h3><div class="table-wrap"><table><thead><tr><th>Category</th><th>Count</th></tr></thead><tbody>' + categoryRows + "</tbody></table></div></article>",
      '<article class="panel"><h3>Counts by Status</h3><div class="table-wrap"><table><thead><tr><th>Status</th><th>Count</th></tr></thead><tbody>' + statusRows + "</tbody></table></div></article>",
      "</div>",
      '<article class="panel" style="margin-top:1rem"><h3>Priority holds</h3><div class="table-wrap"><table><thead><tr><th>Risk Tier</th><th>Source</th><th>File ID</th><th>Category</th><th>Status</th></tr></thead><tbody>' + priorityRows + "</tbody></table></div></article>",
      '<div class="rollup-grid" style="margin-top:1rem">',
      '<article class="panel"><h3>Pending underwriter approvals</h3><ul class="note-list">' + pending + "</ul></article>",
      '<article class="panel"><h3>Guardrail &amp; Compliance Alerts</h3><ul class="note-list guardrail-list">' + alerts + "</ul></article>",
      "</div>"
    ].join("");
  }

  function loadAllCases() {
    state.queue = cases.map(function (item) {
      return createQueueItem(item.id, item.text, engine.triage(item.text));
    });
    saveQueue();
    renderQueue();
    renderRollup();
    showToast("Loaded all 10 synthetic cases into the queue.");
  }

  function clearQueue() {
    state.queue = [];
    saveQueue();
    renderQueue();
    renderRollup();
    showToast("Queue cleared.");
  }

  function renderScorecard(suite) {
    const rows = suite.rows.map(function (row) {
      function mark(ok) {
        return ok ? '<span class="check-pass">Pass</span>' : '<span class="check-fail">Fail</span>';
      }
      return [
        "<tr>",
        "<td>" + escapeHtml(row.id) + "</td>",
        "<td>" + escapeHtml(row.title) + "</td>",
        "<td>" + badge(row.actualRisk) + "</td>",
        "<td>" + mark(row.checks.schema) + "</td>",
        "<td>" + mark(row.checks.risk) + "</td>",
        "<td>" + mark(row.checks.facts) + "</td>",
        "<td>" + mark(row.checks.guardrail) + "</td>",
        "<td>" + row.passed + " / 4</td>",
        "</tr>"
      ].join("");
    }).join("");

    els.scoreTotal.textContent = suite.score + " / " + suite.total;
    els.scoreTotal.className = "score-total " + (suite.passed ? "score-pass" : "score-fail");
    els.scorecardRoot.className = "";
    els.scorecardRoot.innerHTML = [
      '<div class="table-wrap"><table class="scorecard">',
      "<thead><tr><th>Case</th><th>Title</th><th>Risk Tier</th><th>Schema Completeness</th><th>Risk Tier Accuracy</th><th>Zero Fabricated Facts</th><th>Guardrail Adherence</th><th>Score</th></tr></thead>",
      "<tbody>" + rows + "</tbody>",
      "</table></div>"
    ].join("");
  }

  function bindEvents() {
    document.querySelectorAll(".tab-button").forEach(function (button) {
      button.addEventListener("click", function () {
        setView(button.dataset.view);
      });
    });

    els.caseSelect.addEventListener("change", function () {
      if (els.caseSelect.value) loadCase(els.caseSelect.value);
    });

    els.submissionInput.addEventListener("input", function () {
      const matched = cases.find(function (item) { return item.text.trim() === els.submissionInput.value.trim(); });
      markActiveCase(matched ? matched.id : "");
      state.currentSourceLabel = matched ? matched.id : "Custom submission";
    });

    els.runTriage.addEventListener("click", runTriage);
    els.clearIntake.addEventListener("click", function () {
      els.submissionInput.value = "";
      state.currentResult = null;
      state.currentRaw = "";
      markActiveCase("");
      els.triageEmpty.hidden = false;
      els.triageResult.hidden = true;
      els.triageResult.innerHTML = "";
      els.addToQueue.disabled = true;
      els.copyMarkdown.disabled = true;
      els.intakeStatus.textContent = "Intake cleared.";
    });
    els.addToQueue.addEventListener("click", addCurrentToQueue);
    els.copyMarkdown.addEventListener("click", function () {
      if (!state.currentResult) return;
      copyText(engine.resultToMarkdown(state.currentResult, state.currentSourceLabel)).then(function () {
        showToast("Markdown copied.");
      });
    });

    els.queueList.addEventListener("input", function (event) {
      const target = event.target;
      if (!target.dataset.id || !target.dataset.field) return;
      updateApprovalField(target.dataset.id, target.dataset.field, target.value);
    });
    els.queueList.addEventListener("click", function (event) {
      const approveId = event.target.getAttribute("data-approve");
      const returnId = event.target.getAttribute("data-return");
      if (approveId) setApprovalStatus(approveId, "Approved & Logged");
      if (returnId) setApprovalStatus(returnId, "Returned for Revision");
    });

    els.loadAllCases.addEventListener("click", loadAllCases);
    els.clearQueue.addEventListener("click", clearQueue);
    els.copyRollup.addEventListener("click", function () {
      copyText(engine.rollupToMarkdown(engine.buildRollup(state.queue))).then(function () {
        showToast("Rollup markdown copied.");
      });
    });
    els.runValidation.addEventListener("click", function () {
      renderScorecard(engine.runValidationSuite());
    });
  }

  populateCases();
  bindEvents();
  renderQueue();
  renderRollup();
})();
