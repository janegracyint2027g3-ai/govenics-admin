// api/_lib/complianceWorklistAgents.js
// 5-Agent Enterprise Compliance Worklist Orchestrator for GOVENICS Super Admin
// Analyzes Industry, Country, State/Jurisdiction, Employee Count, Entity Type & Target Role
// -> Generates role-scoped obligations -> Writes to Compliance App Workflow (Redis) -> Syncs to Jira Project GV.

function norm(v) {
  return String(v || "").trim().toLowerCase();
}

function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// ── WORKLIST TEMPLATES (Admin selectable or auto-matched from Setup Profile) ──
export const COMPLIANCE_WORKLIST_TEMPLATES = [
  {
    id: "auto",
    name: "Auto-Match from Organization Setup Profile",
    description: "Automatically selects sector + state + headcount statutes from the user's completed Setup Centre.",
  },
  {
    id: "healthcare-complete",
    name: "Healthcare Complete Statutory & Clinical Pack",
    description: "State CEA, BMW Rules, IPC/HAI, NDPS Pharmacy, Fire NOC, SPCB, EPF/ESIC, GST/TDS & DPDP.",
  },
  {
    id: "manufacturing-factory",
    name: "Manufacturing & Factory Statutory Pack",
    description: "Factories Act / DISH, SPCB CTO, Hazardous Waste, Fire NOC, EPF/ESIC/POSH, GST/TDS & MCA.",
  },
  {
    id: "corporate-finance-hr",
    name: "Corporate, Finance, Tax & HR Core Pack",
    description: "MCA MGT-7/AOC-4, GST GSTR-1/3B, TDS 24Q/26Q, State PT, EPF/ESIC, POSH, State S&E & LWF.",
  },
  {
    id: "it-cyber-privacy",
    name: "IT, Cybersecurity & Data Privacy Pack",
    description: "DPDP Act 2023, CERT-In 6-Hour Incident Readiness, ISO 27001 VAPT, State S&E & GST/TDS.",
  },
];

// ── AGENT 1: Organization, Industry & Threshold Analyzer ──────────────────────
function runProfileAnalyzerAgent(input, templateId = "auto") {
  const industryRaw = `${input.industrySector || ""} ${input.subIndustry || ""} ${input.companyName || ""}`.toLowerCase();
  const entityRaw = String(input.businessRegistrationType || "Private Limited Company").toLowerCase();
  const employees = Number(input.employeeCount) || 0;
  const country = String(input.country || "India").trim();
  const state = String(input.state || "Tamil Nadu").trim();
  const city = String(input.city || "").trim();

  let sectorMode = "enterprise";
  if (templateId === "healthcare-complete") sectorMode = "healthcare";
  else if (templateId === "manufacturing-factory") sectorMode = "manufacturing";
  else if (templateId === "it-cyber-privacy") sectorMode = "it-tech";
  else if (templateId === "corporate-finance-hr") sectorMode = "enterprise";
  else if (/health|hospital|clinic|diagnost|lab|pharma|medical|physio/.test(industryRaw)) sectorMode = "healthcare";
  else if (/manufactur|factory|industrial|chemical|firework|textile|auto|machin|engineer|steel|cement/.test(industryRaw)) sectorMode = "manufacturing";
  else if (/it|software|saas|tech|digital|data|cloud|cyber|gcc/.test(industryRaw)) sectorMode = "it-tech";
  else if (/bank|nbfc|bfsi|financ|insur|fintech/.test(industryRaw)) sectorMode = "bfsi";

  const thresholds = [];
  if (employees >= 10) thresholds.push("10+ employees: ESIC, POSH Act ICC, Gratuity, Factories Act (with power)");
  if (employees >= 20) thresholds.push("20+ employees: EPF Act, Payment of Bonus, Contract Labour (CLRA)");
  if (employees >= 100) thresholds.push("100+ employees: Industrial Employment (Standing Orders) Act");
  if (employees >= 250) thresholds.push("250+ employees: Dedicated Safety Committee / EHS Governance");
  if (employees === 0) thresholds.push("Headcount not specified: baseline statutory thresholds applied");

  const isCorporate = /private|public|ltd|limited|company/.test(entityRaw);
  const isIndia = !norm(country) || norm(country) === "in" || norm(country).includes("india");

  return {
    agent: "Agent 1 · Organization & Threshold Analyzer",
    status: "Completed",
    findings: {
      sectorMode,
      employees,
      isCorporate,
      isIndia,
      country,
      state,
      city,
      thresholds,
    },
    summary: `Classified as ${sectorMode.toUpperCase()} (${employees || "N/A"} employees, ${input.businessRegistrationType || "Corporate"}) in ${[city, state, country].filter(Boolean).join(", ")}. Triggered ${thresholds.length} statutory threshold rules.`,
  };
}

// ── AGENT 2: Jurisdiction & Location Regulatory Agent ─────────────────────────
function runJurisdictionAgent(profile, targetRole) {
  const { isIndia, state, country, sectorMode } = profile.findings;
  const s = norm(state);
  const obligations = [];

  const mk = (id, title, fnKey, dept, act, section, authority, jurisdiction, freq, dueDays, risk, iso, evidence, roleMatch) => ({
    templateId: id,
    ruleId: id,
    complianceName: title,
    functionKey: fnKey,
    department: dept,
    actAndRule: act,
    sectionRef: section,
    authority,
    jurisdiction,
    frequency: freq,
    dueDate: addDaysIso(dueDays),
    riskClassification: risk,
    isoStandard: iso,
    evidenceRequirement: evidence,
    defaultRole: roleMatch,
    sourceScope: isIndia ? "State-Specific" : "Country-Specific",
  });

  if (isIndia) {
    if (s === "tn" || s.includes("tamil")) {
      const jur = "Tamil Nadu, India";
      obligations.push(
        mk("LOC-TN-01", "Tamil Nadu Shops & Establishments Registration & Form Z Return", "labour-hr", "Labour & HR", "TN Shops & Establishments Act, 1947", "Sec. 4 / Form A & Z", "Commissioner of Labour, Tamil Nadu", jur, "Annual", 25, "High", "ISO 45001:2018", "TN S&E Certificate & Form Z receipt", "FO (HR)"),
        mk("LOC-TN-02", "Tamil Nadu Labour Welfare Fund (TNLWF) Annual Contribution", "labour-hr", "Labour & HR", "TN Labour Welfare Fund Act, 1972", "Sec. 15 / Rule 11A", "TN Labour Welfare Board", jur, "Annual", 30, "Medium", "ISO 45001:2018", "TNLWF online challan", "FO (HR)"),
        mk("LOC-TN-03", "Tamil Nadu Municipal Professional Tax (Half-Yearly Return)", "taxation-gst", "Finance & Tax", "TN Municipal Corporations Rules", "Half-Yearly Sep/Mar", "Municipal Corporation, TN", jur, "Half-Yearly", 20, "High", "ISO 37301:2021", "TN Municipal PT payment receipts", "FO (Finance)"),
        mk("LOC-TN-04", "TNPCB Consent to Operate (CTO) & Waste Authorization", "ehs", "EHS & Facilities", "Water Act 1974 / Air Act 1981 / TNPCB", "OCMMS TN CTO & Form IV", "Tamil Nadu Pollution Control Board (TNPCB)", jur, "Annual", 15, "Critical", "ISO 14001:2015", "TNPCB CTO order & Annual Waste Return", "FO (EHS)"),
        mk("LOC-TN-05", "Tamil Nadu Fire & Rescue Services (TNFRS) Fire Safety NOC", "licensing-permits", "EHS & Facilities", "TN Fire Service Act, 1985 & NBC Part IV", "Annual Fire NOC", "TN Fire & Rescue Services (TNFRS)", jur, "Annual", 18, "Critical", "ISO 45001:2018", "TNFRS Fire NOC & mock drill log", "FO (EHS)")
      );
      if (sectorMode === "healthcare") {
        obligations.push(
          mk("LOC-TN-HC-01", "Tamil Nadu Clinical Establishments (Regulation) Registration", "licensing-permits", "Clinical Governance", "TN Clinical Establishments Act, 1997 & Rules 2018", "Sec. 3 & 5", "DMRHS Tamil Nadu", jur, "Annual", 12, "Critical", "ISO 9001:2015", "TN CEA Registration Certificate", "FO (Clinical)")
        );
      }
      if (sectorMode === "manufacturing") {
        obligations.push(
          mk("LOC-TN-FAC-01", "Tamil Nadu Factories Licence & Combined Annual Return (Form 22)", "operations-production", "Operations & EHS", "Factories Act, 1948 & TN Factories Rules, 1950", "Rule 7 & 100 (DISH TN)", "DISH Tamil Nadu", jur, "Annual", 14, "Critical", "ISO 45001:2018", "DISH TN Factory Licence & Form 22", "FO (EHS)")
        );
      }
    } else if (s === "kl" || s.includes("kerala") || s.includes("kerela")) {
      const jur = "Kerala, India";
      obligations.push(
        mk("LOC-KL-01", "Kerala Shops & Commercial Establishments Registration & Renewal", "labour-hr", "Labour & HR", "Kerala S&CE Act, 1960", "Sec. 5A", "Labour Commissionerate, Kerala", jur, "Annual", 25, "High", "ISO 45001:2018", "Kerala S&CE Certificate", "FO (HR)"),
        mk("LOC-KL-02", "Kerala Labour Welfare Fund (KLWF) Half-Yearly Contribution", "labour-hr", "Labour & HR", "Kerala LWF Act, 1975", "Sec. 15", "KLWF Board", jur, "Half-Yearly", 22, "Medium", "ISO 45001:2018", "KLWF half-yearly challan", "FO (HR)"),
        mk("LOC-KL-03", "Kerala Local Body Profession Tax (Half-Yearly Return)", "taxation-gst", "Finance & Tax", "Kerala Municipality / Panchayat Raj Act 1994", "Half-Yearly Aug/Feb", "Kerala LSGD", jur, "Half-Yearly", 20, "High", "ISO 37301:2021", "Kerala LSGD PT receipt", "FO (Finance)"),
        mk("LOC-KL-04", "KSPCB Integrated Consent to Operate & Waste Authorization", "ehs", "EHS & Facilities", "Water Act 1974 / Air Act 1981 / KSPCB", "Integrated CTO", "Kerala SPCB (KSPCB)", jur, "Annual", 15, "Critical", "ISO 14001:2015", "KSPCB Integrated CTO", "FO (EHS)"),
        mk("LOC-KL-05", "Kerala Fire & Rescue Services Fire Safety NOC", "licensing-permits", "EHS & Facilities", "KMBR & Kerala Fire Safety", "Annual Fire NOC", "Kerala Fire & Rescue Services", jur, "Annual", 18, "Critical", "ISO 45001:2018", "Kerala Fire NOC", "FO (EHS)")
      );
      if (sectorMode === "healthcare") {
        obligations.push(
          mk("LOC-KL-HC-01", "Kerala Clinical Establishments Registration & Standards", "licensing-permits", "Clinical Governance", "Kerala Clinical Establishments Act, 2018", "Sec. 14 & 16", "District Registering Authority, Kerala", jur, "Annual", 12, "Critical", "ISO 9001:2015", "Kerala CEA Certificate", "FO (Clinical)")
        );
      }
      if (sectorMode === "manufacturing") {
        obligations.push(
          mk("LOC-KL-FAC-01", "Kerala Factories & Boilers Licence Renewal", "operations-production", "Operations & EHS", "Factories Act 1948 & Kerala Factories Rules 1957", "Rule 7 & 122", "Dept. of Factories & Boilers, Kerala", jur, "Annual", 14, "Critical", "ISO 45001:2018", "Kerala Factory Licence", "FO (EHS)")
        );
      }
    } else if (s === "ka" || s.includes("karnataka")) {
      const jur = "Karnataka, India";
      obligations.push(
        mk("LOC-KA-01", "Karnataka Shops & Commercial Establishments (Form U)", "labour-hr", "Labour & HR", "Karnataka S&CE Act, 1961", "Rule 24 (e-Karmika)", "Dept. of Labour, Karnataka", jur, "Annual", 25, "High", "ISO 45001:2018", "e-Karmika Form U receipt", "FO (HR)"),
        mk("LOC-KA-02", "Karnataka Professional Tax Monthly/Annual Return", "taxation-gst", "Finance & Tax", "Karnataka PT Act, 1976", "Sec. 6", "Commercial Taxes, Karnataka", jur, "Monthly", 15, "High", "ISO 37301:2021", "Karnataka PT challan", "FO (Finance)"),
        mk("LOC-KA-04", "Karnataka SPCB Consent to Operate (CFO)", "ehs", "EHS & Facilities", "Water/Air Act & KSPCB XGN", "KSPCB CFO", "Karnataka SPCB", jur, "Annual", 18, "Critical", "ISO 14001:2015", "KSPCB CFO order", "FO (EHS)")
      );
      if (sectorMode === "healthcare") {
        obligations.push(mk("LOC-KA-HC-01", "Karnataka Private Medical Establishments (KPME) Registration", "licensing-permits", "Clinical Governance", "KPME Act, 2007", "Sec. 3 & 5", "KPME Authority, Karnataka", jur, "Annual", 12, "Critical", "ISO 9001:2015", "KPME Certificate", "FO (Clinical)"));
      }
    } else if (s === "mh" || s.includes("maharashtra")) {
      const jur = "Maharashtra, India";
      obligations.push(
        mk("LOC-MH-01", "Maharashtra Shops & Establishments (Form F / Form R)", "labour-hr", "Labour & HR", "Maharashtra S&E Act, 2017", "Sec. 6 / Form R", "Labour Commissionerate, MH", jur, "Annual", 25, "High", "ISO 45001:2018", "Form F & Form R receipt", "FO (HR)"),
        mk("LOC-MH-02", "Maharashtra Professional Tax (PTRC / PTEC)", "taxation-gst", "Finance & Tax", "Maharashtra PT Act, 1975", "Sec. 5 & 6", "Mahagst Dept.", jur, "Monthly", 15, "High", "ISO 37301:2021", "PTRC/PTEC challan", "FO (Finance)"),
        mk("LOC-MH-04", "MPCB Consent to Operate & Form V Statement", "ehs", "EHS & Facilities", "Water/Air Act & MPCB", "MPCB CTO & Form V", "MPCB", jur, "Annual", 18, "Critical", "ISO 14001:2015", "MPCB CTO & Form V", "FO (EHS)")
      );
    } else {
      const label = state || "State";
      const code = label.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "STATE";
      const jur = `${label}, India`;
      obligations.push(
        mk(`LOC-${code}-01`, `${label} Shops & Establishments Registration & Return`, "labour-hr", "Labour & HR", `${label} Shops & Establishments Act`, "State S&E Filing", `${label} Labour Commissionerate`, jur, "Annual", 25, "High", "ISO 45001:2018", `${label} S&E Certificate`, "FO (HR)"),
        mk(`LOC-${code}-02`, `${label} SPCB Consent to Operate & Waste Authorization`, "ehs", "EHS & Facilities", `Water/Air Act & ${label} SPCB`, "State SPCB CTO", `${label} State PCB`, jur, "Annual", 18, "Critical", "ISO 14001:2015", `${label} SPCB CTO`, "FO (EHS)"),
        mk(`LOC-${code}-03`, `${label} Fire Safety NOC & Annual Renewal`, "licensing-permits", "EHS & Facilities", `${label} Fire Safety Rules`, "Fire NOC Renewal", `${label} Fire Services`, jur, "Annual", 20, "Critical", "ISO 45001:2018", `${label} Fire NOC`, "FO (EHS)")
      );
    }
  } else {
    const jur = [state, country].filter(Boolean).join(", ");
    obligations.push(
      mk("LOC-INTL-01", `${country} Corporate Registry & Business License Filing`, "corporate-governance", "Corporate & Legal", `National Corporate Law (${country})`, "Annual Return", `${country} Corporate Registry`, jur, "Annual", 25, "High", "ISO 37301:2021", "Good standing & business license", "CO"),
      mk("LOC-INTL-02", `${country} Data Protection & Breach Readiness Compliance`, "data-privacy", "IT & Cybersecurity", `National Privacy Law (${country})`, "Data Protection Controls", `${country} Privacy Regulator`, jur, "Annual", 20, "Critical", "ISO/IEC 27001:2022", "Privacy policy & ROPA", "FO (IT)"),
      mk("LOC-INTL-03", `${country} Occupational Safety & Fire Compliance`, "ehs", "EHS & Facilities", `National OHS & Fire Law (${country})`, "Annual Safety Audit", `${country} OHS Regulator`, jur, "Annual", 18, "High", "ISO 45001:2018", "Safety audit & fire clearance", "FO (EHS)")
    );
  }

  return {
    agent: "Agent 2 · Jurisdiction & Location Regulatory Agent",
    status: "Completed",
    obligations,
    summary: `Resolved ${obligations.length} location-specific statutes for ${[state, country].filter(Boolean).join(", ")} (target role context: ${targetRole}).`,
  };
}

// ── AGENT 3: Sector, Threshold & Role-Scoped Obligation Agent ─────────────────
function runSectorRoleAgent(profile, jurisdictionResult, targetRole, targetUserName) {
  const { sectorMode, employees, isCorporate, isIndia, country } = profile.findings;
  const centralJur = isIndia ? "Central (India)" : country;
  const sectorObligations = [];

  const mk = (id, title, fnKey, dept, act, section, authority, freq, dueDays, risk, iso, evidence, defaultRole) => ({
    templateId: id,
    ruleId: id,
    complianceName: title,
    functionKey: fnKey,
    department: dept,
    actAndRule: act,
    sectionRef: section,
    authority,
    jurisdiction: centralJur,
    frequency: freq,
    dueDate: addDaysIso(dueDays),
    riskClassification: risk,
    isoStandard: iso,
    evidenceRequirement: evidence,
    defaultRole,
    sourceScope: "Central / Sector",
  });

  // Central Statutory Obligations (Threshold & Entity Driven)
  if (isIndia) {
    sectorObligations.push(
      mk("AGT-TAX-GST", "Monthly GST Return Filing (GSTR-1 & GSTR-3B) & ITC Reconciliation", "taxation-gst", "Finance & Tax", "CGST / SGST Act, 2017", "Sec. 37 & 39", "CBIC / GSTN", "Monthly", 10, "Critical", "ISO 37301:2021", "GSTR-1/3B ARN & GSTR-2B recon", "FO (Finance)"),
      mk("AGT-TAX-TDS", "Monthly TDS Deposit & Quarterly TDS Return (24Q / 26Q)", "taxation-gst", "Finance & Tax", "Income Tax Act, 1961", "Sec. 192 / 194C / 194J", "Income Tax Dept. / TRACES", "Monthly", 7, "Critical", "ISO 37301:2021", "Challan 281 & Form 24Q/26Q receipt", "FO (Finance)")
    );
    if (isCorporate) {
      sectorObligations.push(
        mk("AGT-CORP-MCA", "MCA Annual Return (MGT-7) & Financial Statements (AOC-4)", "corporate-governance", "Corporate & Secretarial", "Companies Act, 2013", "Sec. 92 & 137", "Ministry of Corporate Affairs (MCA)", "Annual", 30, "High", "ISO 37301:2021", "MCA SRN receipts & signed Board Minutes", "CO")
      );
    }
    if (employees >= 10) {
      sectorObligations.push(
        mk("AGT-HR-POSH", "POSH Internal Complaints Committee (ICC) & Annual Report", "labour-hr", "Labour & HR", "Sexual Harassment of Women at Workplace Act, 2013", "Sec. 4 & 21", "District Officer / WCD", "Annual", 28, "High", "ISO 45001:2018", "ICC Constitution Order & Annual POSH Report", "FO (HR)"),
        mk("AGT-HR-ESIC", "Monthly ESIC Contribution & Half-Yearly Return", "labour-hr", "Labour & HR", "Employees' State Insurance Act, 1948", "Sec. 39 & 40 (Due 15th)", "ESIC", "Monthly", 9, "High", "ISO 45001:2018", "ESIC monthly challan & employee roster", "FO (HR)")
      );
    }
    if (employees >= 20) {
      sectorObligations.push(
        mk("AGT-HR-EPF", "Monthly EPF / EPS ECR Filing & Contribution Deposit", "labour-hr", "Labour & HR", "EPF & Miscellaneous Provisions Act, 1952", "Sec. 6 (Due 15th)", "EPFO", "Monthly", 8, "Critical", "ISO 45001:2018", "EPFO ECR challan & TRRN confirmation", "FO (HR)")
      );
    }
    sectorObligations.push(
      mk("AGT-IT-DPDP", "DPDP Act Personal Data Governance & CERT-In 6-Hour Incident Readiness", "data-privacy", "IT & Cybersecurity", "DPDP Act, 2023 & CERT-In Directions, 2022", "Sec. 8 DPDP / CERT-In", "MeitY / CERT-In", "Quarterly", 21, "High", "ISO/IEC 27001:2022", "Consent notice, ROPA & 180-day log retention proof", "FO (IT)")
    );
  }

  // Sector-Specific Obligations (Comprehensive verified statutory libraries across 9+ categories)
  if (sectorMode === "healthcare") {
    sectorObligations.push(
      // 1. Hospital Licensing & Regulatory
      mk("AGT-HC-PCPNDT", "PCPNDT Act Ultrasound Registration & Monthly Form F Filing (5th of Month)", "licensing-permits", "Hospital Licensing & Regulatory", "PC & PNDT Act, 1994 & Rules 1996", "Sec. 18 & Rule 9 (Form F)", "District Appropriate Authority (PCPNDT)", "Monthly", 6, "Critical", "ISO 37301:2021", "PCPNDT Certificate, Form F monthly online receipt & signage photo", "FO (Clinical)"),
      mk("AGT-HC-MTP", "MTP Act Approved Centre Registration & Confidential Form III Register", "licensing-permits", "Hospital Licensing & Regulatory", "Medical Termination of Pregnancy Act, 1971 (Amended 2021)", "Sec. 4 & Rule 5", "District Level Committee / CMO", "Quarterly", 20, "High", "ISO 37301:2021", "MTP Approval Certificate & sealed Form III register audit", "FO (Clinical)"),

      // 2. Clinical Governance & Patient Safety
      mk("AGT-HC-NABH", "NABH 5th Ed. Clinical Quality Indicators & Mortality/Morbidity Review", "quality-management", "Clinical Governance & Patient Safety", "NABH 5th Edition Accreditation Standards", "CQI Chapter & Clinical Audit", "NABH / Hospital Quality Committee", "Monthly", 12, "Critical", "ISO 9001:2015", "Monthly CQI dashboard, M&M committee minutes & CAPA log", "FO (Clinical)"),
      mk("AGT-HC-CONSENT", "Informed Consent, Patient Rights Charter & Grievance Redressal Audit", "quality-management", "Clinical Governance & Patient Safety", "Clinical Establishments Standards & Consumer Protection Act 2019", "PRE Chapter / Patient Charter", "Hospital Ethics & Grievance Committee", "Monthly", 15, "High", "ISO 9001:2015", "Sampled signed informed consent audit & grievance closure log", "FO (Clinical)"),
      mk("AGT-HC-CRED", "Clinician Credentialing & Medical / Nursing / Physiotherapy Council Renewal", "quality-management", "Clinical Governance & Patient Safety", "NMC Act 2019, INC Act & NCAHP Act 2021 (Allied Healthcare)", "Practitioner Registration & Privileging", "State Medical / Nursing / Physiotherapy Council", "Quarterly", 22, "Critical", "ISO 9001:2015", "Verified active council registration certificates & privilege matrix", "FO (Clinical)"),
      mk("AGT-HC-CODEBLUE", "Emergency Triage, Code Blue & Crash Cart Daily Readiness Audit", "quality-management", "Clinical Governance & Patient Safety", "NABH COP Chapter & Emergency Care Guidelines", "COP.2 / Code Blue Protocol", "Clinical Governance Committee", "Monthly", 9, "Critical", "ISO 9001:2015", "Signed crash cart seal checklist & Code Blue drill log", "FO (Clinical)"),

      // 3. Infection Prevention & Control (IPC)
      mk("AGT-HC-IPC", "Hospital-Acquired Infection (HAI) Surveillance & Monthly IPC Committee Audit", "infection-control", "Infection Prevention & Control", "NABH 5th Ed. HIC Standards & ICMR IPC Guidelines", "HIC.1–HIC.8 (CLABSI/CAUTI/SSI/VAP)", "Hospital IPC Committee / NABH", "Monthly", 14, "Critical", "ISO 9001:2015", "Monthly HAI surveillance rates & hand-hygiene compliance audit", "FO (Clinical)"),
      mk("AGT-HC-CSSD", "CSSD Autoclave Biological / Chemical Sterilization Validation Log", "infection-control", "Infection Prevention & Control", "NABH HIC Standards & CDC Sterilization Guidelines", "HIC.6 Sterilization Assurance", "IPC Officer & CSSD Lead", "Weekly", 5, "High", "ISO 13485:2016", "Autoclave spore test reports, Bowie-Dick strips & batch recall log", "FO (Clinical)"),
      mk("AGT-HC-IMMUN", "Healthcare Worker Hepatitis-B Immunization & Needle-Stick Injury (PEP) Log", "infection-control", "Infection Prevention & Control", "BMW Rules 2016 Rule 4(m) & OSHA/ICMR Occupational Safety", "Rule 4(m) Immunization & PEP", "Occupational Health & IPC Team", "Quarterly", 24, "High", "ISO 45001:2018", "Staff Hep-B vaccination register & NSI post-exposure prophylaxis log", "FO (EHS)"),

      // 4. Biomedical Waste & Environmental
      mk("AGT-HC-BMW", "Biomedical Waste Daily Bar-Coded Manifest & Monthly CBWTF Reconciliation", "ehs", "Biomedical Waste & Environmental", "Bio-Medical Waste Management Rules, 2016 (Amended 2018/2019)", "Rule 4, 8 & Bar-Code System", "CPCB / State PCB", "Monthly", 11, "Critical", "ISO 14001:2015", "CBWTF bar-coded manifest & daily segregation audit", "FO (EHS)"),
      mk("AGT-HC-BMW-IV", "Biomedical Waste Annual Report (Form IV) & Public Website Disclosure", "ehs", "Biomedical Waste & Environmental", "Bio-Medical Waste Management Rules, 2016", "Rule 13 (Form IV — Due June 30)", "State Pollution Control Board (SPCB)", "Annual", 28, "Critical", "ISO 14001:2015", "Filed Form IV acknowledgement & hospital website publication proof", "FO (EHS)"),

      // 5. Pharmacy & Controlled Drugs
      mk("AGT-HC-PHARM", "Hospital Pharmacy Retail/Wholesale License (Form 20/21) & Schedule H1 Audit", "pharmacy-drugs", "Pharmacy & Controlled Drugs", "Drugs & Cosmetics Act, 1940 & Rules, 1945", "Form 20/21 & Schedule H1 Register", "State Drugs Control Administration", "Monthly", 16, "Critical", "ISO 13485:2016", "Valid Drug Licence & Schedule H1 dispensing register", "FO (Clinical)"),
      mk("AGT-HC-NDPS", "Narcotic & Psychotropic Drugs (NDPS) Double-Lock Custody & Stock Audit", "pharmacy-drugs", "Pharmacy & Controlled Drugs", "NDPS Act, 1985 & State NDPS Rules", "Essential Narcotic Drugs (END) Register", "State Drugs Controller / Excise", "Monthly", 13, "Critical", "ISO 13485:2016", "Signed NDPS shift-handover ledger & empty ampoule destruction log", "FO (Clinical)"),
      mk("AGT-HC-COLD", "Cold-Chain Vaccine & High-Alert Medication (LASA) Temperature Monitoring", "pharmacy-drugs", "Pharmacy & Controlled Drugs", "NABH MOM Chapter & CDSCO Good Storage Practices", "MOM.3 Cold-Chain 2°C–8°C", "Chief Pharmacist", "Monthly", 10, "High", "ISO 13485:2016", "Calibrated data-logger temperature charts & near-expiry audit", "FO (Clinical)"),

      // 6. Medical Equipment & Radiation Safety
      mk("AGT-HC-AERB", "AERB e-LORA Radiation Facility License, TLD Badges & RSO Compliance", "medical-equipment", "Medical Equipment & Radiation Safety", "Atomic Energy (Radiation Protection) Rules, 2004", "AERB e-LORA License & TLD Dosimetry", "Atomic Energy Regulatory Board (AERB)", "Quarterly", 17, "Critical", "ISO 45001:2018", "Valid AERB e-LORA licence, QA test report & quarterly TLD dose report", "FO (EHS)"),
      mk("AGT-HC-CALIB", "Biomedical Equipment Preventive Maintenance & NABL-Traceable Calibration", "medical-equipment", "Medical Equipment & Radiation Safety", "NABH FMS Chapter & Legal Metrology / ISO 13485", "FMS.5 Biomedical Asset Calibration", "Biomedical Engineering Lead", "Quarterly", 21, "High", "ISO 13485:2016", "NABL calibration certificates (ventilators, monitors, physio modalities) & PPM log", "FO (EHS)"),
      mk("AGT-HC-MGPS", "Medical Gas Pipeline (MGPS) & PESO Liquid Medical Oxygen Storage Compliance", "medical-equipment", "Medical Equipment & Radiation Safety", "Static & Mobile Pressure Vessels (Unfired) Rules, 2016", "PESO LMO License & MGPS Pressure Check", "PESO / Chief Controller of Explosives", "Quarterly", 19, "Critical", "ISO 45001:2018", "Valid PESO LMO licence, manifold alarm test & cylinder hydro-test log", "FO (EHS)"),

      // 7. Medical Records & Data Privacy
      mk("AGT-HC-MRD", "Medical Records Retention (3-Year IPD / Medico-Legal Archive) & Audit", "data-privacy", "Medical Records & Data Privacy", "Indian Medical Council (Professional Conduct) Regulations, 2002", "Reg. 1.3.1 (3-Year IPD / Permanent MLC)", "Medical Records Dept. / NMC", "Quarterly", 23, "High", "ISO/IEC 27001:2022", "MRD completeness audit, MLC register & 72-hour record release log", "FO (IT)"),
      mk("AGT-HC-ABDM", "ABDM / HFR / HPR Digital Health Integration & Telemedicine Guidelines Audit", "data-privacy", "Medical Records & Data Privacy", "Telemedicine Practice Guidelines 2020 & ABDM Health Data Policy", "HFR / HPR Registry & Consent Artefacts", "National Health Authority (NHA)", "Quarterly", 26, "Medium", "ISO/IEC 27001:2022", "Active HFR/HPR registration & telemedicine consent log", "FO (IT)"),

      // 8. Fire, Building & Infrastructure Safety
      mk("AGT-HC-CEIG", "Electrical Safety (CEIG / DG Set Approval) & Hospital Lift License Renewal", "facility-safety", "Fire & Infrastructure Safety", "Central Electricity Authority (Safety) Regulations & State Lift Act", "Annual CEIG & Lift Fitness Certificate", "Chief Electrical Inspector (CEIG)", "Annual", 27, "Critical", "ISO 45001:2018", "Valid CEIG inspection certificate, earthing test & lift fitness permit", "FO (EHS)"),
      mk("AGT-HC-MOCK", "Hospital Disaster Management Plan & Bi-Annual Code Red Evacuation Drill", "facility-safety", "Fire & Infrastructure Safety", "NDMA Hospital Safety Guidelines & NBC Part IV", "Bi-Annual Mock Drill & Fire Audit", "Hospital Safety Committee / Fire Dept.", "Half-Yearly", 18, "High", "ISO 22301:2019", "Signed mock drill report, evacuation timings & corrective action tracker", "FO (EHS)"),

      // 9. Blood Bank & Transfusion Safety
      mk("AGT-HC-BLOOD", "Blood Centre License (Form 28-C), TTI Screening & Haemovigilance (HvPI)", "blood-bank", "Blood Bank & Transfusion Safety", "Drugs & Cosmetics Rules 1945 (Part XII-B) & NBTC Guidelines", "Form 28-C & Monthly HvPI Reporting", "CDSCO / State FDA & SBTC", "Monthly", 15, "Critical", "ISO 15189:2022", "Valid Form 28-C licence, 100% TTI screening log & HvPI submission", "FO (Clinical)")
    );
  } else if (sectorMode === "manufacturing") {
    sectorObligations.push(
      mk("AGT-MFG-HAZ", "Hazardous & Other Wastes Manifest (Form 10) & Annual Return (Form 4)", "ehs", "EHS & Pollution Control", "Hazardous & Other Wastes Rules, 2016", "Rule 6 & 19", "CPCB / SPCB", "Quarterly", 15, "Critical", "ISO 14001:2015", "Form 10 manifests & Form 4 return", "FO (EHS)"),
      mk("AGT-MFG-ENV", "Annual Environmental Statement (Form V) & Ambient Air / Stack Monitoring", "ehs", "EHS & Pollution Control", "Environment (Protection) Rules, 1986", "Rule 14 (Form V — Due Sep 30)", "State Pollution Control Board", "Annual", 25, "High", "ISO 14001:2015", "NABL stack/ambient monitoring report & Form V filing receipt", "FO (EHS)"),
      mk("AGT-MFG-SAFE", "Machinery Guarding, Lifting Tackles (Form 11) & Pressure Vessel Audit", "operations-production", "Factory & Industrial Safety", "Factories Act, 1948", "Sec. 21, 29, 31 & 40B", "Chief Inspector of Factories (DISH)", "Quarterly", 19, "Critical", "ISO 45001:2018", "Competent Person Form 8/11 certificates & safety committee minutes", "FO (EHS)"),
      mk("AGT-MFG-BOILER", "Industrial Boiler Inspection & IBR Certificate Renewal", "operations-production", "Factory & Industrial Safety", "Boilers Act, 1923 & Indian Boiler Regulations (IBR)", "Sec. 8 Annual Boiler Inspection", "Directorate of Boilers", "Annual", 22, "Critical", "ISO 45001:2018", "Valid IBR boiler fitness certificate & qualified operator licence", "FO (EHS)"),
      mk("AGT-MFG-METRO", "Legal Metrology Packaged Commodities & Weighbridge Verification", "quality-management", "Quality & Product Standards", "Legal Metrology Act, 2009 & Packaged Commodities Rules, 2011", "LMPC Registration & Stamping", "Controller of Legal Metrology", "Annual", 24, "High", "ISO 9001:2015", "LMPC certificate & stamped weighing instrument verification", "FO")
    );
  } else if (sectorMode === "it-tech") {
    sectorObligations.push(
      mk("AGT-IT-SOC", "Information Security VAPT, Access Review & ISO 27001 Control Audit", "it-cybersecurity", "IT & Cybersecurity", "IT Act 2000 Sec. 43A & ISO/IEC 27001:2022", "Annex A.5 / A.8", "CERT-In / InfoSec Audit", "Quarterly", 18, "Critical", "ISO/IEC 27001:2022", "VAPT closure report & quarterly RBAC access review", "FO (IT)"),
      mk("AGT-IT-BCP", "Business Continuity (BCP) & Disaster Recovery (DR) Failover Drill", "it-cybersecurity", "IT & Cybersecurity", "ISO 22301:2019 & CERT-In Resilience Guidelines", "BCP/DR RTO-RPO Test", "CISO / IT Governance", "Half-Yearly", 24, "High", "ISO 22301:2019", "Signed DR failover test report & backup verification log", "FO (IT)")
    );
  } else if (sectorMode === "bfsi") {
    sectorObligations.push(
      mk("AGT-BFSI-KYC", "KYC / AML Transaction Monitoring & FIU-IND Suspicious Report Review", "legal-regulatory", "Compliance & Risk", "PMLA 2002 & RBI Master Direction on KYC", "Sec. 12 PMLA", "RBI / FIU-IND", "Monthly", 12, "Critical", "ISO 37301:2021", "Monthly AML screening sign-off & FIU-IND log", "CCO")
    );
  }

  const combined = [...jurisdictionResult.obligations, ...sectorObligations];

  // Strict Role & Department Scoping:
  // Specialist roles (Clinical/Physio/Doctor/Nurse/EHS/HR/Finance/IT) receive ONLY obligations relevant to their role & department
  const roleUpper = String(targetRole || "CCO").toUpperCase();
  const isSpecialist =
    /EHS|SAFETY|HR|LABOUR|FINANCE|TAX|CLINICAL|PHYSIO|DOCTOR|NURSE|PHARM|LAB|IT|CYBER|PRIVACY/.test(roleUpper);

  const scoped = combined.filter((ob) => {
    if (!isSpecialist) return true;
    if (/EHS|SAFETY/.test(roleUpper)) {
      return ["ehs", "operations-production", "licensing-permits", "facility-safety", "medical-equipment", "infection-control"].includes(ob.functionKey);
    }
    if (/HR|LABOUR/.test(roleUpper)) return ob.functionKey === "labour-hr";
    if (/FINANCE|TAX/.test(roleUpper)) return ["taxation-gst", "finance-accounting", "corporate-governance"].includes(ob.functionKey);
    if (/CLINICAL|PHYSIO|DOCTOR|NURSE|PHARM|LAB/.test(roleUpper)) {
      return ["licensing-permits", "quality-management", "infection-control", "ehs", "pharmacy-drugs", "medical-equipment", "data-privacy", "facility-safety", "blood-bank"].includes(ob.functionKey);
    }
    if (/IT|CYBER|PRIVACY/.test(roleUpper)) return ["data-privacy", "it-cybersecurity"].includes(ob.functionKey);
    return true;
  });

  const finalList = (scoped.length > 0 ? scoped : combined).map((ob) => {
    const responsibleRole = isSpecialist ? targetRole : ob.defaultRole || targetRole;
    const accountableRole = roleUpper === "CEO" || roleUpper === "BOD" ? "CEO" : "CCO";
    return {
      ...ob,
      responsibleRole,
      accountableRole,
      consultedRole: "LEG",
      informedRole: "CEO",
      owner: targetUserName || responsibleRole,
      status: "To Do",
    };
  });

  return {
    agent: "Agent 3 · Sector & Role Applicability Agent",
    status: "Completed",
    worklist: finalList,
    summary: `Scoped ${finalList.length} verified obligations for role '${targetRole}' (${jurisdictionResult.obligations.length} location + ${sectorObligations.length} central/sector evaluated).`,
  };
}

// ── MAIN 5-AGENT ORCHESTRATOR ─────────────────────────────────────────────────
export async function runComplianceWorklistAgents({
  redis,
  supabaseUrl,
  supabaseServiceKey,
  targetUser,
  targetRole,
  templateId = "auto",
  jiraAssigneeEmail,
  actorEmail,
}) {
  const companyId = targetUser.companyId || targetUser.userId;
  const companyName = targetUser.companyName || "GOVENICS Organization";
  const nowIso = new Date().toISOString();
  const chosenTemplate =
    COMPLIANCE_WORKLIST_TEMPLATES.find((t) => t.id === templateId) || COMPLIANCE_WORKLIST_TEMPLATES[0];

  // Agent 1: Profile & Threshold Analysis (respecting selected Worklist Template)
  const agent1 = runProfileAnalyzerAgent(targetUser, chosenTemplate.id);

  // Agent 2: Jurisdiction & Location Regulatory Pack
  const agent2 = runJurisdictionAgent(agent1, targetRole);

  // Agent 3: Sector & Role Applicability Scoping
  const agent3 = runSectorRoleAgent(agent1, agent2, targetRole, targetUser.fullName);
  const worklist = agent3.worklist;

  // Agent 4: Compliance App Workflow Writer (Upstash Redis -> Compliance Workflows + Checklist)
  let workflowSaved = false;
  let existingWorklistCount = 0;
  try {
    const wlKey = `gov:compliance:fn-worklist:${companyId}`;
    const rawWl = await redis.get(wlKey).catch(() => null);
    const records = rawWl ? (typeof rawWl === "string" ? JSON.parse(rawWl) : rawWl) : {};
    existingWorklistCount = Object.keys(records).length;

    for (const item of worklist) {
      const prev = records[item.templateId];
      // Preserve existing Completed / In Progress status if already tracked
      const nextStatus = prev?.status && prev.status !== "To Do" ? prev.status : "To Do";
      records[item.templateId] = {
        ...(prev || {}),
        templateId: item.templateId,
        complianceName: item.complianceName,
        functionKey: item.functionKey,
        department: item.department,
        actAndRule: item.actAndRule,
        jurisdiction: item.jurisdiction,
        authority: item.authority,
        frequency: item.frequency,
        riskClassification: item.riskClassification,
        isoStandard: item.isoStandard,
        responsibleRole: item.responsibleRole,
        accountableRole: item.accountableRole,
        owner: item.owner,
        ownerEmail: targetUser.email || "",
        status: nextStatus,
        dueDate: prev?.dueDate || item.dueDate,
        generatedByAdminAgent: true,
        templateIdUsed: chosenTemplate.id,
        templateName: chosenTemplate.name,
        updatedAt: nowIso,
        history: [
          {
            from: prev?.status || "New",
            to: nextStatus,
            actor: `Admin Multi-Agent (${actorEmail})`,
            timestamp: nowIso,
            comment: `Generated for role ${item.responsibleRole} (${item.jurisdiction})`,
          },
          ...(prev?.history || []),
        ].slice(0, 20),
      };
    }

    await redis.set(wlKey, JSON.stringify(records));
    workflowSaved = true;
  } catch {
    workflowSaved = false;
  }

  const agent4 = {
    agent: "Agent 4 · Compliance App Workflow Writer Agent",
    status: workflowSaved ? "Completed" : "Warning",
    summary: workflowSaved
      ? `Synced ${worklist.length} role-scoped tasks into Compliance App Workflow (gov:compliance:fn-worklist:${companyId}; prior records: ${existingWorklistCount}).`
      : "Failed to write to Redis workflow store.",
  };

  // Agent 5: Jira GV Automation Agent
  const defaultJiraEmail = (
    jiraAssigneeEmail ||
    process.env.JIRA_DEFAULT_ASSIGNEE_EMAIL ||
    process.env.JIRA_EMAIL ||
    "janegracy.int2027g3@gmail.com"
  ).trim();

  const jiraCreated = [];
  const jiraSkipped = [];
  let jiraSuccess = false;
  const jiraKeyByObligation = {};

  if (supabaseUrl && supabaseServiceKey && worklist.length > 0) {
    const byDept = new Map();
    for (const item of worklist) {
      const dept = item.department || "Compliance";
      if (!byDept.has(dept)) byDept.set(dept, []);
      byDept.get(dept).push(item);
    }

    const period = nowIso.slice(0, 7);
    for (const [dept, items] of Array.from(byDept.entries()).slice(0, 12)) {
      const first = items[0];
      const roleCategory = `[R: ${first.responsibleRole} · A: ${first.accountableRole}] ${dept}`;
      try {
        const res = await fetch(`${supabaseUrl}/functions/v1/jira-compliance-engine`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${supabaseServiceKey}`,
            apikey: supabaseServiceKey,
          },
          body: JSON.stringify({
            action: "activate_category",
            companyId,
            companyName,
            category: roleCategory,
            assigneeEmail: defaultJiraEmail,
            assigneeUserId: targetUser.userId || companyId,
            actor: actorEmail || defaultJiraEmail,
            obligations: items.map((ob) => ({
              obligationId: ob.templateId,
              complianceName: `[R: ${ob.responsibleRole} · A: ${ob.accountableRole}] ${ob.complianceName}`,
              statutoryReference: `${ob.actAndRule} (${ob.sectionRef})`,
              compliancePeriod: ob.frequency === "Annual" ? String(new Date().getFullYear()) : period,
              periodicity: ob.frequency,
              dueDate: ob.dueDate,
              jurisdiction: ob.jurisdiction,
              authority: ob.authority,
              requiredDocuments: ob.evidenceRequirement,
              priority: ob.riskClassification,
              riskLevel: ob.riskClassification,
            })),
          }),
          signal: AbortSignal.timeout(15000),
        });
        const jData = await res.json().catch(() => null);
        if (jData?.success) jiraSuccess = true;
        for (const cr of jData?.created || []) {
          jiraCreated.push({ obligationId: cr.obligation_id, jiraKey: cr.jira_issue_key, parentKey: cr.parent_jira_key });
          if (cr.obligation_id && cr.jira_issue_key) jiraKeyByObligation[cr.obligation_id] = cr.jira_issue_key;
        }
        for (const sk of jData?.skipped || []) {
          jiraSkipped.push(sk);
          const m = typeof sk === "string" ? sk.match(/::([^:]+)::[^(]+\((GV-\d+)\)/) : null;
          if (m) jiraKeyByObligation[m[1]] = m[2];
        }
      } catch {
        // continue with remaining departments
      }
    }

    // Write Jira issue keys back into the Redis workflow store so Compliance App displays live Jira links
    if (workflowSaved && Object.keys(jiraKeyByObligation).length > 0) {
      try {
        const wlKey = `gov:compliance:fn-worklist:${companyId}`;
        const rawWl = await redis.get(wlKey).catch(() => null);
        const records = rawWl ? (typeof rawWl === "string" ? JSON.parse(rawWl) : rawWl) : {};
        for (const [obId, jKey] of Object.entries(jiraKeyByObligation)) {
          if (records[obId]) records[obId].jiraIssueKey = jKey;
        }
        await redis.set(wlKey, JSON.stringify(records));
      } catch {
        // non-blocking
      }
    }
  }

  const enrichedWorklist = worklist.map((w) => ({
    ...w,
    jiraIssueKey: jiraKeyByObligation[w.templateId] || null,
  }));

  const agent5 = {
    agent: "Agent 5 · Jira GV Automation Agent",
    status: jiraSuccess ? "Completed" : "Warning",
    summary: jiraSuccess
      ? `Synced to Jira Project GV (${jiraCreated.length} new subtasks created, ${jiraSkipped.length} existing linked) · Assignee: ${defaultJiraEmail}.`
      : "Jira sync attempted — verify Jira API token/permissions in Supabase Secrets.",
  };

  return {
    generatedAt: nowIso,
    templateUsed: chosenTemplate,
    companyId,
    companyName,
    targetUser: {
      userId: targetUser.userId,
      fullName: targetUser.fullName,
      email: targetUser.email,
      role: targetRole,
      industrySector: targetUser.industrySector,
      location: [targetUser.city, targetUser.state, targetUser.country].filter(Boolean).join(", "),
      employeeCount: agent1.findings.employees,
    },
    agentTrace: [agent1, agent2, agent3, agent4, agent5],
    jiraSummary: {
      success: jiraSuccess,
      assigneeEmail: defaultJiraEmail,
      createdCount: jiraCreated.length,
      skippedCount: jiraSkipped.length,
      created: jiraCreated,
    },
    workflowSynced: workflowSaved,
    worklist: enrichedWorklist,
  };
}
