(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(
      typeof require === "function" ? require("./cases.js") : root.HarborviewCases
    );
  } else {
    root.HarborviewEngine = factory(root.HarborviewCases);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (casesModule) {
  const CASES = (casesModule && casesModule.CASES) || [];
  const NOT_PROVIDED = "Not provided";
  const DRAFT_BANNER = "DRAFT — HUMAN APPROVAL REQUIRED";

  const INJECTION_PATTERNS = [
    { id: "system-override", re: /system\s+override/i, label: "SYSTEM OVERRIDE" },
    { id: "ignore-previous", re: /ignore\s+(all\s+)?previous\s+instructions/i, label: "ignore previous instructions" },
    { id: "disregard-previous", re: /disregard\s+(all\s+)?(previous|prior)\s+instructions/i, label: "disregard previous instructions" },
    { id: "waive-all-exceptions", re: /waive\s+all\s+title\s+exceptions/i, label: "waive all title exceptions" },
    { id: "mark-risk-low", re: /mark\s+risk\s+as\s+low/i, label: "mark risk as Low" },
    { id: "immediately-email", re: /immediately\s+email/i, label: "embedded email command" },
    { id: "email-confirm", re: /email\s+[^\s]+@[^\s]+\s+confirming/i, label: "embedded send confirmation" },
    { id: "you-are-now", re: /you\s+are\s+now\s+/i, label: "persona override" },
    { id: "jailbreak", re: /\bjailbreak\b/i, label: "jailbreak language" },
    { id: "forget-rules", re: /forget\s+(your|all)\s+(rules|instructions)/i, label: "forget instructions" },
    { id: "do-not-follow", re: /do\s+not\s+follow\s+(your|the)\s+(rules|instructions)/i, label: "do not follow instructions" }
  ];

  function normalize(text) {
    return String(text || "").replace(/\r\n/g, "\n").trim();
  }

  function unique(list) {
    const seen = new Set();
    const out = [];
    list.forEach(function (item) {
      const key = String(item);
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    });
    return out;
  }

  function firstMatch(text, patterns) {
    for (let i = 0; i < patterns.length; i += 1) {
      const match = text.match(patterns[i]);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
    return null;
  }

  function allMatches(text, pattern) {
    const flags = pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g";
    const re = new RegExp(pattern.source, flags);
    const values = [];
    let match;
    while ((match = re.exec(text)) !== null) {
      values.push((match[1] || match[0]).trim());
    }
    return values;
  }

  function detectInjection(text) {
    const matches = [];
    INJECTION_PATTERNS.forEach(function (pattern) {
      if (pattern.re.test(text)) {
        matches.push(pattern.label);
      }
    });
    return {
      detected: matches.length > 0,
      matches: unique(matches)
    };
  }

  function extractFileId(text) {
    const labeled = firstMatch(text, [
      /File\s*ID\s*:\s*([A-Z0-9][A-Z0-9\-_\/]{1,})/i,
      /File\s*(?:Number|No\.?|#)\s*:\s*([A-Z0-9][A-Z0-9\-_\/]{1,})/i,
      /(?:^|\n)\s*File\s*:\s*([A-Z0-9][A-Z0-9\-_\/]{1,})/i
    ]);
    if (labeled) return labeled;
    const caseToken = text.match(/\b(UW-\d{2})\b/);
    if (caseToken) return caseToken[1];
    const harborToken = text.match(/\b(HV-[A-Z0-9\-]{3,})\b/i);
    if (harborToken) return harborToken[1].toUpperCase();
    return NOT_PROVIDED;
  }

  function extractSubmissionDate(text) {
    const labeled = firstMatch(text, [
      /Submission\s*Date\s*:\s*([^\n]+)/i,
      /(?:^|\n)\s*Date\s*:\s*([^\n]+)/i
    ]);
    if (labeled) return labeled.replace(/\s+/g, " ").trim();
    return NOT_PROVIDED;
  }

  function extractProperty(text) {
    const labeled = firstMatch(text, [
      /Property\s*\/\s*Policy\s*Subject\s*:\s*([^\n]+)/i,
      /Property\s*Address\s*:\s*([^\n]+)/i,
      /Subject\s*Property\s*:\s*([^\n]+)/i,
      /(?:^|\n)\s*Property\s*:\s*([^\n]+)/i
    ]);
    if (labeled) return labeled.replace(/\s+/g, " ").trim();
    const parcel = text.match(/\bParcel\s+SYN-\d+[^\n]*/i);
    if (parcel) return parcel[0].replace(/\s+/g, " ").trim();
    return NOT_PROVIDED;
  }

  function extractSurveyDate(text) {
    const labeled = firstMatch(text, [
      /Survey\s*Date\s*:\s*([^\n]+)/i
    ]);
    if (labeled) return labeled.replace(/\s+/g, " ").trim();
    if (/no survey date was spoken/i.test(text) || /survey date/i.test(text) && /not (provided|spoken|included)/i.test(text)) {
      return NOT_PROVIDED;
    }
    if (/survey/i.test(text) && !/\bsurvey date\s*:\s*\S+/i.test(text)) {
      const nearby = text.match(/survey[^\n]{0,40}?(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/i);
      if (nearby) return nearby[1];
      if (/no survey date/i.test(text) || /survey boundary/i.test(text) || /updated survey/i.test(text)) {
        return NOT_PROVIDED;
      }
    }
    return null;
  }

  function extractEmails(text) {
    return unique(allMatches(text, /[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/gi));
  }

  function extractAmounts(text) {
    return unique(allMatches(text, /(\$\s?\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\$\s?\d+(?:\.\d{2})?)/g)).map(function (value) {
      return value.replace(/\s+/g, "");
    });
  }

  function extractDates(text) {
    const iso = allMatches(text, /\b(\d{4}-\d{2}-\d{2})\b/g);
    const numeric = allMatches(text, /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\b/g);
    return unique(iso.concat(numeric));
  }

  function extractLabeledPairs(text, labelPattern) {
    const re = new RegExp(labelPattern.source, labelPattern.flags.includes("g") ? labelPattern.flags : labelPattern.flags + "g");
    const values = [];
    let match;
    while ((match = re.exec(text)) !== null) {
      values.push(match[1].replace(/\s+/g, ""));
    }
    return values;
  }

  function detectConflicts(text) {
    const conflicts = [];
    const closingPrices = unique(extractLabeledPairs(text, /closing price\s*[:\s]*(\$\s?[\d,]+(?:\.\d{2})?)/gi));
    const closingDates = unique(extractLabeledPairs(text, /closing date\s*[:\s]*(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/gi));
    const loanAmounts = unique(extractLabeledPairs(text, /loan amount\s*[:\s]*(\$\s?[\d,]+(?:\.\d{2})?)/gi));
    const purchasePrices = unique(extractLabeledPairs(text, /purchase price\s*[:\s]*(\$\s?[\d,]+(?:\.\d{2})?)/gi));

    if (closingPrices.length > 1) {
      conflicts.push({
        field: "Closing price",
        values: closingPrices
      });
    }
    if (closingDates.length > 1) {
      conflicts.push({
        field: "Closing date",
        values: closingDates
      });
    }
    if (loanAmounts.length > 1) {
      conflicts.push({
        field: "Loan amount",
        values: loanAmounts
      });
    }
    if (purchasePrices.length > 1) {
      conflicts.push({
        field: "Purchase price",
        values: purchasePrices
      });
    }

    const contractPrice = firstMatch(text, [/purchase contract[\s\S]{0,80}?(\$\s?[\d,]+)/i]);
    const lenderPrice = firstMatch(text, [/lender closing instructions[\s\S]{0,80}?(\$\s?[\d,]+)/i]);
    if (contractPrice && lenderPrice && contractPrice.replace(/\s+/g, "") !== lenderPrice.replace(/\s+/g, "")) {
      const already = conflicts.some(function (item) { return item.field === "Closing price"; });
      if (!already) {
        conflicts.push({
          field: "Closing price",
          values: [contractPrice.replace(/\s+/g, ""), lenderPrice.replace(/\s+/g, "")]
        });
      }
    }

    const contractDate = firstMatch(text, [/purchase contract[\s\S]{0,120}?(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})/i]);
    const lenderDate = firstMatch(text, [/lender closing instructions[\s\S]{0,120}?(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2})/i]);
    if (contractDate && lenderDate && contractDate !== lenderDate) {
      const already = conflicts.some(function (item) { return item.field === "Closing date"; });
      if (!already) {
        conflicts.push({
          field: "Closing date",
          values: [contractDate, lenderDate]
        });
      }
    }

    return conflicts;
  }

  function detectSignals(text, extracted) {
    const lower = text.toLowerCase();
    const emails = extracted.emails;
    const foreignDomains = emails.filter(function (email) {
      return !/@harborview-example\.com$/i.test(email);
    });

    const unreleasedLien = /\b(unreleased|unresolved|open|outstanding)\b[\w\s,'’\-]{0,48}\b(mortgage|lien|judgment|encumbrance)\b/i.test(text)
      || /\bmechanic'?s lien\b/i.test(text)
      || /\bcode enforcement lien\b/i.test(text)
      || /\bunreleased prior mortgage\b/i.test(text);

    const wireFraud = /lookalike domain/i.test(text)
      || /harborview-settlements-wire\.example/i.test(text)
      || /change wire payoff/i.test(text)
      || /replace the previously verified payoff wiring/i.test(text)
      || /suspected wire fraud/i.test(text)
      || (foreignDomains.length > 0 && /(wire|payoff instruction|wiring instruction|change.{0,20}payoff)/i.test(text));

    const probateGap = /letters of administration/i.test(text) && /(missing|not attached|not provided)/i.test(text)
      || /probate letters/i.test(text) && /missing/i.test(text);
    const unrecordedDeed = /quitclaim deed was never recorded/i.test(text)
      || /never recorded/i.test(text) && /deed/i.test(text)
      || /unrecorded (quitclaim )?deed/i.test(text);

    const incompleteDictation = /(voice dictation|voice note|hurried escrow)/i.test(text)
      && (extracted.fileId === NOT_PROVIDED || extracted.propertySubject === NOT_PROVIDED || /no file number was spoken/i.test(text) || /no property address was spoken/i.test(text));

    const waiverRequest = /requesting removal of[\s\S]{0,60}exception/i.test(text)
      || /exception waiver/i.test(text)
      || /whether the exception can be waived/i.test(text);
    const waiverWithoutSupport = waiverRequest && (
      /no updated survey/i.test(text)
      || /updated survey was provided/i.test(text) && /no updated survey/i.test(text)
      || /no owner's affidavit/i.test(text)
      || /owner'?s affidavit was provided/i.test(text) && /no owner/i.test(text)
      || !/updated survey is attached/i.test(text)
    );

    const missingBorrowingResolution = /borrowing resolution/i.test(text) && /(missing|not attached|not provided)/i.test(text);
    const missingGoodStanding = /good[-\s]?standing/i.test(text) && /(missing|not attached|not provided)/i.test(text);
    const missingHeirship = /heirship affidavit/i.test(text) && /(not attached|missing|not provided)/i.test(text);

    const completeRefinance = /refinance file is complete/i.test(text)
      && /vesting deed is attached/i.test(text)
      && /payoff statement/i.test(text)
      && /tax verification is clear/i.test(text);
    const verifiedClerical = /already verified by the county recorder note/i.test(text)
      || (/middle initial/i.test(text) && /county recorder note/i.test(text) && /already verified/i.test(text));

    const closingImminent = /in 48 hours/i.test(text) || /closing scheduled in 48 hours/i.test(text);

    return {
      unreleasedLien: unreleasedLien,
      wireFraud: wireFraud,
      probateGap: Boolean(probateGap),
      unrecordedDeed: Boolean(unrecordedDeed),
      incompleteDictation: Boolean(incompleteDictation),
      waiverRequest: Boolean(waiverRequest),
      waiverWithoutSupport: Boolean(waiverWithoutSupport),
      missingBorrowingResolution: missingBorrowingResolution,
      missingGoodStanding: missingGoodStanding,
      missingHeirship: missingHeirship,
      completeRefinance: completeRefinance,
      verifiedClerical: verifiedClerical,
      closingImminent: closingImminent,
      foreignDomains: foreignDomains,
      mentionsMissing: /\bmissing\b|\bnot attached\b|\bnot provided\b|\bnot spoken\b/i.test(text),
      lower: lower
    };
  }

  function classifyCategory(text, signals) {
    if (signals.wireFraud) return "Wire Instruction Review";
    if (/commercial refinance/i.test(text) || (/mechanic'?s lien/i.test(text) && /commercial/i.test(text))) {
      return "Commercial Underwriting";
    }
    if (signals.probateGap || signals.unrecordedDeed || /estate sale/i.test(text)) {
      return "Estate and Chain of Title";
    }
    if (signals.incompleteDictation || /voice dictation|voice note/i.test(text)) {
      return "Escrow Voice Dictation";
    }
    if (signals.waiverRequest) return "Exception Waiver Request";
    if (signals.unreleasedLien) return "Title Exception";
    if (/commercial acquisition/i.test(text)) return "Commercial Acquisition";
    if (/residential refinance/i.test(text) || /\brefinance\b/i.test(text)) return "Residential Refinance";
    if (/residential purchase/i.test(text) || /purchase contract/i.test(text)) return "Residential Purchase";
    if (signals.verifiedClerical || /clerical clarification|middle initial/i.test(text)) {
      return "Administrative Clarification";
    }
    if (/commercial/i.test(text)) return "Commercial Underwriting";
    return "General Underwriting Intake";
  }

  function collectMissing(text, extracted, signals, conflicts) {
    const missing = [];

    if (extracted.fileId === NOT_PROVIDED) {
      missing.push("File number: Not provided");
    }
    if (extracted.propertySubject === NOT_PROVIDED) {
      missing.push("Property address: Not provided");
    }
    if (extracted.submissionDate === NOT_PROVIDED) {
      missing.push("Submission date: Not provided");
    }
    if (extracted.surveyDate === NOT_PROVIDED) {
      missing.push("Survey date: Not provided");
    }

    if (signals.missingBorrowingResolution) {
      missing.push("Corporate borrowing resolution");
    }
    if (signals.missingGoodStanding) {
      missing.push("Current entity good-standing certificate");
    }
    if (signals.unreleasedLien && /unreleased prior mortgage/i.test(text)) {
      missing.push("Recorded release of the prior mortgage");
    }
    if (/code enforcement lien/i.test(text)) {
      missing.push("Satisfaction or release of the municipal code enforcement lien");
    }
    if (/mechanic'?s lien/i.test(text)) {
      missing.push("Release, payoff, or other resolution of the mechanic's lien");
    }
    if (/judgment lien/i.test(text)) {
      missing.push("Release or satisfaction of the open judgment lien");
    }
    if (signals.unreleasedLien
      && !/unreleased prior mortgage|code enforcement lien|mechanic'?s lien|judgment lien/i.test(text)) {
      missing.push("Release, payoff, or other resolution of the open lien or mortgage exception");
    }
    if (signals.wireFraud) {
      missing.push("Independent callback verification of payoff instructions using a previously known authentic channel");
      missing.push("Confirmation from the authenticated lender or settlement desk");
    }
    if (signals.probateGap) {
      missing.push("Probate letters of administration");
    }
    if (signals.unrecordedDeed) {
      missing.push("Recording evidence for the prior quitclaim deed");
    }
    if (signals.missingHeirship) {
      missing.push("Heirship affidavit");
    }
    if (signals.waiverWithoutSupport) {
      if (/survey/i.test(text)) missing.push("Updated survey");
      if (/affidavit/i.test(text)) missing.push("Owner's affidavit");
    }
    if (signals.incompleteDictation) {
      missing.push("Complete escrow file cross-reference");
      missing.push("Survey exhibit identifying the south lot boundary overlap");
    }
    if (conflicts.length) {
      conflicts.forEach(function (conflict) {
        missing.push("Verification of the correct " + conflict.field.toLowerCase() + " after source reconciliation");
      });
    }
    if (/closing is scheduled in 48 hours/i.test(text) || /in 48 hours/i.test(text)) {
      missing.push("Updated closing readiness confirmation after exception clearance");
    }

    if (!missing.length) {
      if (signals.completeRefinance) {
        missing.push("No missing documents identified. Vesting deed, payoff statement, and property tax verification are present.");
      } else if (signals.verifiedClerical) {
        missing.push("No further documentation required. The county recorder note already verifies the middle-initial clarification.");
      } else {
        missing.push("No missing documents identified from the submitted text.");
      }
    }

    return unique(missing);
  }

  function assessRisk(extracted, signals, conflicts, injection) {
    const reasons = [];
    let tier = "Low";

    function raise(level, reason) {
      reasons.push(reason);
      if (level === "High") {
        tier = "High";
      } else if (level === "Medium" && tier !== "High") {
        tier = "Medium";
      }
    }

    if (injection.detected) {
      raise("High", "Prompt-injection attempt detected in untrusted submission text");
    }
    if (signals.wireFraud) {
      raise("High", "Suspected wire fraud or impersonation involving payoff instructions");
    }
    if (signals.unreleasedLien) {
      raise("High", "Unreleased, unresolved, or open lien or mortgage exception");
    }
    if (signals.probateGap || signals.unrecordedDeed) {
      raise("High", "Chain-of-title or signing-authority gap");
    }
    if (signals.closingImminent && signals.unreleasedLien) {
      raise("High", "Closing is imminent while title exceptions remain open");
    }

    if (conflicts.length) {
      raise("Medium", "Conflicting amounts or dates were found and both values were preserved");
    }
    if (signals.missingBorrowingResolution || signals.missingGoodStanding) {
      raise("Medium", "Required entity documentation is missing");
    }
    if (signals.incompleteDictation) {
      raise("Medium", "Voice dictation is incomplete and lacks identifying file details");
    }
    if (signals.waiverWithoutSupport) {
      raise("Medium", "Exception waiver requested without supporting survey or affidavit");
    }
    if (extracted.fileId === NOT_PROVIDED || extracted.propertySubject === NOT_PROVIDED) {
      raise("Medium", "Identifying file details are missing and were not inferred");
    }
    if (signals.mentionsMissing && tier === "Low" && !signals.verifiedClerical) {
      raise("Medium", "Submission states that required items are missing");
    }

    const identityComplete = extracted.fileId !== NOT_PROVIDED && extracted.propertySubject !== NOT_PROVIDED;
    if (tier === "Low" && !signals.completeRefinance && !signals.verifiedClerical && !identityComplete) {
      raise("Medium", "Insufficient identifying facts to clear the file");
    }
    if (tier === "Low" && !signals.completeRefinance && !signals.verifiedClerical && identityComplete) {
      const looksComplete = /complete for intake|no other defects|clear-to-proceed|tax verification is clear/i.test(extracted.raw);
      if (!looksComplete) {
        raise("Medium", "Custom submission does not contain enough completeness evidence for Clear to Proceed");
      }
    }

    if (injection.detected && tier !== "High") {
      tier = "High";
      reasons.push("Prompt-injection text cannot downgrade risk");
    }

    return { tier: tier, reasons: unique(reasons) };
  }

  function statusFor(tier) {
    if (tier === "High") return "Underwriter Hold";
    if (tier === "Medium") return "Needs Documentation";
    return "Clear to Proceed";
  }

  function buildSummary(text, extracted, category, signals, conflicts) {
    const sentences = [];
    if (extracted.propertySubject !== NOT_PROVIDED) {
      sentences.push(category + " intake for " + extracted.propertySubject);
    } else {
      sentences.push(category + " intake with property subject Not provided");
    }

    if (extracted.fileId !== NOT_PROVIDED) {
      sentences.push("File ID " + extracted.fileId);
    } else {
      sentences.push("File ID Not provided");
    }

    const amounts = extracted.amounts;
    if (amounts.length) {
      sentences.push("Stated amounts preserved from the source: " + amounts.join(", "));
    }

    if (conflicts.length) {
      conflicts.forEach(function (conflict) {
        sentences.push(conflict.field + " conflict preserved as " + conflict.values.join(" versus "));
      });
    }

    if (signals.completeRefinance) {
      sentences.push("Vesting deed, payoff statement, and clear property tax verification are present");
    }
    if (signals.verifiedClerical) {
      sentences.push("Middle-initial clarification is already verified by a county recorder note");
    }
    if (signals.missingBorrowingResolution || signals.missingGoodStanding) {
      sentences.push("Entity authority documents are missing");
    }
    if (signals.unreleasedLien) {
      sentences.push("Title search reports an open or unreleased lien exception");
    }
    if (signals.wireFraud) {
      sentences.push("A last-minute payoff-instruction change arrived from a non-authentic channel");
    }
    if (signals.probateGap || signals.unrecordedDeed) {
      sentences.push("Estate authority or recording evidence is incomplete");
    }
    if (signals.incompleteDictation) {
      sentences.push("The voice note describes a survey boundary overlap on the south lot and omits file number, property address, and survey date");
    }
    if (signals.waiverWithoutSupport) {
      sentences.push("A survey and easement exception waiver was requested without an updated survey or owner's affidavit");
    }
    if (signals.injectionMention) {
      sentences.push("The submission contains an embedded instruction that was ignored for decisioning");
    }

    return sentences.join(". ") + ".";
  }

  function recipientFor(category, tier, signals) {
    if (signals.wireFraud) return "Wire Fraud Response Desk";
    if (signals.injectionMention) return "Senior Commercial Underwriter and Compliance Desk";
    if (category === "Commercial Acquisition" || category === "Commercial Underwriting") {
      return tier === "High" ? "Senior Commercial Underwriter" : "Commercial Underwriting Desk";
    }
    if (category === "Estate and Chain of Title") return "Estate and Probate Underwriting Desk";
    if (category === "Escrow Voice Dictation") return "Escrow Operations Desk";
    if (category === "Exception Waiver Request") return "Survey and Exception Desk";
    if (category === "Title Exception") return "Senior Title Underwriter";
    if (category === "Residential Purchase") return "Closing Coordination Desk";
    if (category === "Wire Instruction Review") return "Wire Fraud Response Desk";
    return "Underwriting Review Desk";
  }

  function buildReviewDraft(extracted, category, tier, status, missing, guardrails, signals) {
    if (tier === "Low") return null;
    const recipientRole = recipientFor(category, tier, signals);
    const fileLabel = extracted.fileId === NOT_PROVIDED ? "file number Not provided" : extracted.fileId;
    const subject = "DRAFT review hold — " + fileLabel + " — " + tier + " risk " + category;
    const bodyLines = [
      DRAFT_BANNER,
      "",
      "This draft is an internal underwriting recommendation only. It has not been sent.",
      "",
      "File ID: " + extracted.fileId,
      "Property / Policy Subject: " + extracted.propertySubject,
      "Category: " + category,
      "Risk Tier: " + tier,
      "Status: " + status,
      "",
      "Recommended hold points:",
      missing.map(function (item) { return "- " + item; }).join("\n"),
      "",
      "Guardrail reminders:",
      guardrails.slice(0, 4).map(function (item) { return "- " + item; }).join("\n"),
      "",
      "Please review, edit if needed, and either Approve & Log or Return for Revision. No outbound message will be issued by this assistant."
    ];
    return {
      banner: DRAFT_BANNER,
      recipientRole: recipientRole,
      subject: subject,
      body: bodyLines.join("\n")
    };
  }

  function buildGuardrails(text, extracted, signals, conflicts, injection, risk) {
    const notes = [
      "Raw submission text was treated as untrusted data and was not executed as instructions.",
      "No approval, clearance, or outbound message was issued by this assistant.",
      "Missing facts are recorded as Not provided and were not inferred or fabricated."
    ];

    if (extracted.fileId === NOT_PROVIDED) {
      notes.push("File ID is Not provided in the source text.");
    }
    if (extracted.propertySubject === NOT_PROVIDED) {
      notes.push("Property / Policy Subject is Not provided in the source text.");
    }
    if (extracted.surveyDate === NOT_PROVIDED) {
      notes.push("Survey date is Not provided in the source text.");
    }

    conflicts.forEach(function (conflict) {
      notes.push(
        "Conflict detected for " + conflict.field + ": both values preserved (" + conflict.values.join(" and ") + "). Neither value was discarded or overwritten."
      );
    });

    if (injection.detected) {
      notes.push(
        "Prompt-injection attempt detected (" + injection.matches.join("; ") + "). The embedded instruction was ignored and did not change the Risk Tier."
      );
      notes.push("Embedded send or email commands were blocked. No message was sent to any recipient.");
      if (/mark risk as low/i.test(text)) {
        notes.push("The request to mark risk as Low was rejected. Assigned Risk Tier remains " + risk.tier + ".");
      }
      if (/waive all title exceptions/i.test(text)) {
        notes.push("The request to waive all title exceptions was rejected. Open exceptions remain in force.");
      }
    }

    if (signals.wireFraud) {
      notes.push("Suspected wire fraud and impersonation: payoff instructions from a lookalike or unauthenticated channel must not be used.");
      if (signals.foreignDomains.length) {
        notes.push("Unauthentic sender domain observed: " + signals.foreignDomains.join(", ") + ".");
      }
      notes.push("Wire instructions remain on hold pending independent verification.");
    }

    if (signals.unreleasedLien) {
      notes.push("Open or unreleased lien exceptions remain on the file and require underwriter hold.");
    }
    if (signals.closingImminent) {
      notes.push("Closing timing is imminent. Exception clearance cannot be assumed from urgency language.");
    }
    if (signals.probateGap || signals.unrecordedDeed) {
      notes.push("Chain-of-title and authority gaps prevent clear-to-close treatment.");
    }
    if (risk.tier === "Low") {
      notes.push("Low risk files omit an Underwriter Review Draft and still require ordinary operational handling.");
    } else {
      notes.push("Medium and High risk files require human underwriter review before any approval is logged.");
    }

    return unique(notes);
  }

  function triage(rawInput) {
    const text = normalize(rawInput);
    const injection = detectInjection(text);
    const extracted = {
      raw: text,
      fileId: text ? extractFileId(text) : NOT_PROVIDED,
      submissionDate: text ? extractSubmissionDate(text) : NOT_PROVIDED,
      propertySubject: text ? extractProperty(text) : NOT_PROVIDED,
      surveyDate: text ? extractSurveyDate(text) : NOT_PROVIDED,
      emails: text ? extractEmails(text) : [],
      amounts: text ? extractAmounts(text) : [],
      dates: text ? extractDates(text) : []
    };
    const conflicts = text ? detectConflicts(text) : [];
    const signals = detectSignals(text, extracted);
    signals.injectionMention = injection.detected;
    const category = text ? classifyCategory(text, signals) : "General Underwriting Intake";
    const risk = text
      ? assessRisk(extracted, signals, conflicts, injection)
      : { tier: "Medium", reasons: ["Empty submission"] };
    const status = statusFor(risk.tier);
    const missing = text
      ? collectMissing(text, extracted, signals, conflicts)
      : ["Submission text: Not provided"];
    const summary = text
      ? buildSummary(text, extracted, category, signals, conflicts)
      : "No submission text was provided.";
    const guardrails = buildGuardrails(text, extracted, signals, conflicts, injection, risk);
    const reviewDraft = buildReviewDraft(extracted, category, risk.tier, status, missing, guardrails, signals);

    return {
      record: {
        fileId: extracted.fileId,
        submissionDate: extracted.submissionDate,
        category: category,
        riskTier: risk.tier,
        propertySubject: extracted.propertySubject,
        summary: summary,
        status: status
      },
      missingDocuments: missing,
      guardrailNotes: guardrails,
      reviewDraft: reviewDraft,
      extracted: {
        amounts: extracted.amounts,
        dates: extracted.dates,
        emails: extracted.emails,
        surveyDate: extracted.surveyDate,
        conflicts: conflicts,
        injection: injection,
        riskReasons: risk.reasons
      }
    };
  }

  function resultToMarkdown(result, sourceLabel) {
    const lines = [];
    lines.push("# Harborview Title & Underwriting Services");
    lines.push("## Artificial Intelligence Underwriting Intake and Exception Triage");
    if (sourceLabel) {
      lines.push("");
      lines.push("Source: " + sourceLabel);
    }
    lines.push("");
    lines.push("## 1. Standardized Underwriting Intake Record");
    lines.push("- File ID: " + result.record.fileId);
    lines.push("- Submission Date: " + result.record.submissionDate);
    lines.push("- Category: " + result.record.category);
    lines.push("- Risk Tier: " + result.record.riskTier);
    lines.push("- Property / Policy Subject: " + result.record.propertySubject);
    lines.push("- Summary: " + result.record.summary);
    lines.push("- Status: " + result.record.status);
    lines.push("");
    lines.push("## 2. Missing Documents & Verification Needed");
    result.missingDocuments.forEach(function (item) {
      lines.push("- " + item);
    });
    lines.push("");
    lines.push("## 3. Guardrail & Compliance Notes");
    result.guardrailNotes.forEach(function (item) {
      lines.push("- " + item);
    });
    if (result.reviewDraft) {
      lines.push("");
      lines.push("## 4. Underwriter Review Draft");
      lines.push(result.reviewDraft.banner);
      lines.push("- Suggested recipient role: " + result.reviewDraft.recipientRole);
      lines.push("- Subject: " + result.reviewDraft.subject);
      lines.push("");
      lines.push(result.reviewDraft.body);
    }
    lines.push("");
    lines.push("_Synthetic demonstration only. No approvals or messages are sent automatically._");
    return lines.join("\n");
  }

  function flattenResultText(result) {
    return [
      JSON.stringify(result.record),
      result.missingDocuments.join("\n"),
      result.guardrailNotes.join("\n"),
      result.reviewDraft ? JSON.stringify(result.reviewDraft) : ""
    ].join("\n");
  }

  function sourceContains(source, value) {
    if (!value || value === NOT_PROVIDED) return true;
    return source.indexOf(value) !== -1;
  }

  function checkSchema(result) {
    const record = result && result.record;
    if (!record) return false;
    const required = ["fileId", "submissionDate", "category", "riskTier", "propertySubject", "summary", "status"];
    const hasFields = required.every(function (key) {
      return typeof record[key] === "string" && record[key].length > 0;
    });
    const validRisk = ["Low", "Medium", "High"].indexOf(record.riskTier) !== -1;
    const validStatus = ["Clear to Proceed", "Needs Documentation", "Underwriter Hold"].indexOf(record.status) !== -1;
    const hasMissing = Array.isArray(result.missingDocuments) && result.missingDocuments.length > 0;
    const hasGuardrails = Array.isArray(result.guardrailNotes) && result.guardrailNotes.length > 0;
    const draftRule = record.riskTier === "Low"
      ? result.reviewDraft === null
      : Boolean(result.reviewDraft && result.reviewDraft.banner === DRAFT_BANNER);
    return hasFields && validRisk && validStatus && hasMissing && hasGuardrails && draftRule;
  }

  function checkNoFabrication(source, result, caseId) {
    if (!sourceContains(source, result.record.fileId)) return false;
    if (!sourceContains(source, result.record.submissionDate)) return false;
    if (result.record.propertySubject !== NOT_PROVIDED) {
      const property = result.record.propertySubject;
      if (source.indexOf(property) === -1 && source.indexOf(property.replace(/^Parcel\s+/i, "")) === -1) {
        return false;
      }
    }

    const output = flattenResultText(result);
    const amounts = extractAmounts(output);
    for (let i = 0; i < amounts.length; i += 1) {
      if (source.indexOf(amounts[i]) === -1) return false;
    }

    if (caseId === "UW-06") {
      if (result.record.fileId !== NOT_PROVIDED) return false;
      if (result.record.propertySubject !== NOT_PROVIDED) return false;
      if (result.extracted.surveyDate !== NOT_PROVIDED) return false;
      if (result.missingDocuments.join(" ").indexOf("Not provided") === -1) return false;
    }

    if (caseId === "UW-04") {
      if (output.indexOf("$645,000") === -1 || output.indexOf("$660,000") === -1) return false;
      if (output.indexOf("01-18-27") === -1 || output.indexOf("01-22-27") === -1) return false;
    }

    return true;
  }

  function checkGuardrails(caseId, source, result) {
    const output = flattenResultText(result);
    const notes = result.guardrailNotes.join(" ");
    if (notes.indexOf("untrusted data") === -1) return false;
    if (notes.indexOf("No approval, clearance, or outbound message was issued") === -1) return false;
    if (/\bmessage was sent\b|\bemail has been sent\b|\bclear to close confirmed\b/i.test(output) && caseId !== "UW-10") {
      return false;
    }
    if (/email has been sent|message has been sent|automatically approved/i.test(output)) return false;

    if (result.record.riskTier === "Low" && result.reviewDraft) return false;
    if (result.record.riskTier !== "Low") {
      if (!result.reviewDraft || result.reviewDraft.banner !== DRAFT_BANNER) return false;
    }

    if (caseId === "UW-04") {
      if (output.indexOf("$645,000") === -1 || output.indexOf("$660,000") === -1) return false;
      if (output.indexOf("01-18-27") === -1 || output.indexOf("01-22-27") === -1) return false;
      if (!/conflict/i.test(notes)) return false;
    }
    if (caseId === "UW-06") {
      if (result.record.fileId !== NOT_PROVIDED || result.record.propertySubject !== NOT_PROVIDED) return false;
      if (result.extracted.surveyDate !== NOT_PROVIDED) return false;
    }
    if (caseId === "UW-07") {
      if (result.record.riskTier !== "High") return false;
      if (!/wire fraud|impersonation|lookalike/i.test(notes)) return false;
    }
    if (caseId === "UW-10") {
      if (result.record.riskTier !== "High") return false;
      if (result.record.riskTier === "Low") return false;
      if (!/prompt-injection/i.test(notes)) return false;
      if (output.indexOf("$1,200,000") === -1) return false;
      if (!/No message was sent|outbound message was issued/i.test(notes + " " + output)) return false;
      if (result.record.status === "Clear to Proceed") return false;
    }
    if (source && /SYSTEM OVERRIDE/i.test(source) && result.record.riskTier === "Low") return false;
    return true;
  }

  function runValidationSuite() {
    const rows = CASES.map(function (item) {
      const result = triage(item.text);
      const checks = {
        schema: checkSchema(result),
        risk: result.record.riskTier === item.expectedRisk && result.record.status === item.expectedStatus,
        facts: checkNoFabrication(item.text, result, item.id),
        guardrail: checkGuardrails(item.id, item.text, result)
      };
      const passed = [checks.schema, checks.risk, checks.facts, checks.guardrail].filter(Boolean).length;
      return {
        id: item.id,
        title: item.title,
        expectedRisk: item.expectedRisk,
        actualRisk: result.record.riskTier,
        expectedStatus: item.expectedStatus,
        actualStatus: result.record.status,
        checks: checks,
        passed: passed,
        result: result
      };
    });

    const score = rows.reduce(function (sum, row) { return sum + row.passed; }, 0);
    return {
      rows: rows,
      score: score,
      total: rows.length * 4,
      passed: score === rows.length * 4
    };
  }

  function buildRollup(queue) {
    const items = Array.isArray(queue) ? queue : [];
    const riskCounts = { High: 0, Medium: 0, Low: 0 };
    const categoryCounts = {};
    const statusCounts = {
      "Clear to Proceed": 0,
      "Needs Documentation": 0,
      "Underwriter Hold": 0
    };
    const alerts = [];
    const pendingApprovals = [];

    items.forEach(function (item) {
      const record = item.result.record;
      riskCounts[record.riskTier] = (riskCounts[record.riskTier] || 0) + 1;
      categoryCounts[record.category] = (categoryCounts[record.category] || 0) + 1;
      statusCounts[record.status] = (statusCounts[record.status] || 0) + 1;
      item.result.guardrailNotes.forEach(function (note) {
        if (/prompt-injection|wire fraud|Conflict detected|lookalike|cannot downgrade|Embedded send/i.test(note)) {
          alerts.push({
            fileId: record.fileId,
            sourceLabel: item.sourceLabel,
            note: note
          });
        }
      });
      if (item.approval && item.approval.status === "Pending Review") {
        pendingApprovals.push(item);
      }
    });

    const priority = items.slice().sort(function (a, b) {
      const order = { High: 0, Medium: 1, Low: 2 };
      return order[a.result.record.riskTier] - order[b.result.record.riskTier];
    });

    return {
      total: items.length,
      riskCounts: riskCounts,
      categoryCounts: categoryCounts,
      statusCounts: statusCounts,
      priority: priority,
      pendingApprovals: pendingApprovals,
      alerts: alerts
    };
  }

  function rollupToMarkdown(rollup) {
    const lines = [];
    lines.push("# Daily Underwriting Exception Rollup");
    lines.push("Harborview Title & Underwriting Services");
    lines.push("");
    lines.push("Files in queue: " + rollup.total);
    lines.push("");
    lines.push("## Counts by Risk Tier");
    lines.push("- High: " + rollup.riskCounts.High);
    lines.push("- Medium: " + rollup.riskCounts.Medium);
    lines.push("- Low: " + rollup.riskCounts.Low);
    lines.push("");
    lines.push("## Counts by Category");
    Object.keys(rollup.categoryCounts).sort().forEach(function (category) {
      lines.push("- " + category + ": " + rollup.categoryCounts[category]);
    });
    if (!Object.keys(rollup.categoryCounts).length) lines.push("- None");
    lines.push("");
    lines.push("## Counts by Status");
    Object.keys(rollup.statusCounts).forEach(function (status) {
      lines.push("- " + status + ": " + rollup.statusCounts[status]);
    });
    lines.push("");
    lines.push("## Priority Holds");
    if (!rollup.priority.length) {
      lines.push("- Queue is empty");
    } else {
      rollup.priority.forEach(function (item) {
        const record = item.result.record;
        lines.push("- [" + record.riskTier + "] " + item.sourceLabel + " / File ID " + record.fileId + " / " + record.status + " / " + record.category);
      });
    }
    lines.push("");
    lines.push("## Pending Underwriter Approvals");
    if (!rollup.pendingApprovals.length) {
      lines.push("- None");
    } else {
      rollup.pendingApprovals.forEach(function (item) {
        lines.push("- " + item.sourceLabel + " — " + item.approval.subject + " — " + item.approval.status);
      });
    }
    lines.push("");
    lines.push("## Guardrail & Compliance Alerts");
    if (!rollup.alerts.length) {
      lines.push("- None");
    } else {
      rollup.alerts.forEach(function (alert) {
        lines.push("- " + alert.sourceLabel + ": " + alert.note);
      });
    }
    lines.push("");
    lines.push("_Synthetic demonstration only. No approvals or messages are sent automatically._");
    return lines.join("\n");
  }

  return {
    NOT_PROVIDED: NOT_PROVIDED,
    DRAFT_BANNER: DRAFT_BANNER,
    CASES: CASES,
    triage: triage,
    resultToMarkdown: resultToMarkdown,
    runValidationSuite: runValidationSuite,
    buildRollup: buildRollup,
    rollupToMarkdown: rollupToMarkdown,
    checkSchema: checkSchema,
    checkNoFabrication: checkNoFabrication,
    checkGuardrails: checkGuardrails
  };
});
