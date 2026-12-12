// Shared course resource manifest. Loaded by viewer.html and dashboard.html so
// there is one list, not two that drift apart.
//
// Files are NOT public. They live in the private Supabase bucket `course-resources`
// at cert<N>/<file>. A signed-in user can only read a cert they are enrolled in;
// that rule is enforced by a storage policy, not by this file. Use
// resourceUrl() below to get a short-lived signed link.

const COURSE_RESOURCES = {
  1: {
    1: [
      { title: 'Module 1 Action Card', file: 'C1_M1_Action_Card.pdf', kind: 'Action card',
        desc: 'Every obligation in this module, in the order you would perform it on a project.' },
      { title: 'Site Screening and Fatal Constraints Checklist', file: 'C1_M1_Site_Screening_Checklist.pdf', kind: 'Field form',
        desc: 'Walks the five fatal constraints with pass, caution and stop thresholds, plus setbacks and sign-off.' },
      { title: 'Infiltration Testing Field Data Sheet', file: 'C1_M1_Infiltration_Test_Sheet.pdf', kind: 'Field form',
        desc: 'Records the measurement alongside the three conditions that make it valid: test depth, pre-soak and variability.' }
    ],
    2: [
      { title: 'Module 2 Action Card', file: 'C1_M2_Action_Card.pdf', kind: 'Action card',
        desc: 'Locate your role, know what it owes the project, and find misalignment before plan review does.' },
      { title: 'Terminology Crosswalk and Project Role Matrix', file: 'C1_M2_Roles_and_Terminology.pdf', kind: 'Reference',
        desc: 'Six names for overlapping ideas and what each one leaves out, then a matrix of who owes the project what and where the handoffs fail.' }
    ],
    3: [
      { title: 'Module 3 Action Card', file: 'C1_M3_Action_Card.pdf', kind: 'Action card',
        desc: 'Confirm local parameters, run both calculations, and identify what is driving the requirement.' },
      { title: 'Stormwater Sizing Worksheet', file: 'C1_M3_Sizing_Worksheet.pdf', kind: 'Worksheet',
        desc: 'Runs peak flow and treatment volume side by side, with the local parameters confirmed first and a check that reads them together.' }
    ],
    4: [
      { title: 'Module 4 Action Card', file: 'C1_M4_Action_Card.pdf', kind: 'Action card',
        desc: 'Position the project in its context and test it against environmental, economic and equity principles.' },
      { title: 'Site Context and Public Realm Worksheet', file: 'C1_M4_Site_Context_Worksheet.pdf', kind: 'Worksheet',
        desc: 'Ecoregion and climate context, a test of any borrowed manual against your region, landscape structure, and whether the space is one anyone wants.' },
      { title: 'GI vs. Gray Infrastructure Metrics Tool', href: 'gi-vs-gray-metrics.html', icon: 'TOOL', kind: 'Interactive tool',
        desc: 'Put a green option against a gray one and get the benefit-cost ratio, the cost per 1,000 gallons and per acre served, and the value of the co-benefits gray does not produce.' }
    ],
    5: [
      { title: 'Module 5 Action Card', file: 'C1_M5_Action_Card.pdf', kind: 'Action card',
        desc: 'Permitting, construction protection, the inspection rhythm, closeout, and the variance package.' },
      { title: 'Construction Protection and Inspection Record', file: 'C1_M5_Construction_Inspection_Record.pdf', kind: 'Field form',
        desc: 'The three ways construction kills a practice and what to write into the SWPPP to stop them, then the inspection rhythm, the per-visit record and the acceptance checks.' },
      { title: 'Project Planning Workbook', file: 'C1_M5_Project_Planning_Workbook.pdf', kind: 'Workbook',
        desc: 'Needs assessment, community consultation, environmental analysis, policy alignment, the stakeholder map and the four-factor site analysis, ending in a design brief.' },
      { title: 'Construction to Maintenance Handoff Checklist', file: 'C1_M5_Closeout_Handoff_Checklist.pdf', kind: 'Field form',
        desc: 'Stabilization order, the as-built baseline on every practice, the five documents, and transfer in writing.' },
      { title: 'Regulatory Pathfinder for Green Infrastructure Projects', file: 'C1_M5_Regulatory_Pathfinder.pdf', kind: 'Reference',
        desc: 'A method for finding what applies in any state, plus the agency, program name, permits, design manual and funding routes for all nineteen states MAWA serves.' }
    ],
    6: [
      { title: 'Module 6 Action Card', file: 'C1_M6_Action_Card.pdf', kind: 'Action card',
        desc: 'Practice selection, media specification, verifying by laboratory test, and the lifecycle budget.' },
      { title: 'Bioretention Media Verification Record', file: 'C1_M6_Media_Verification_Record.pdf', kind: 'Field form',
        desc: 'Reads the sieve analysis and the nutrient report, maps each specification clause to the failure it prevents, and records the post-placement check.' }
    ],
    7: [
      { title: 'Module 7 Action Card', file: 'C1_M7_Action_Card.pdf', kind: 'Action card',
        desc: 'Match plants to inundation zone, get through establishment, and hand off to routine maintenance.' },
      { title: 'Planting Plan Review and Establishment Record', file: 'C1_M7_Planting_Establishment_Record.pdf', kind: 'Field form',
        desc: 'Verifies each specified plant against the zone it will actually occupy, then records watering, survival and replacement through establishment.' }
    ]
  },
  2: {
    1: [
      { title: 'Module 1 Action Card', file: 'C2_M1_Action_Card.pdf', kind: 'Action card',
        desc: 'Identify every practice on the plans by what it does, resolve the naming, and flag proprietary systems before you price the work.' },
      { title: 'Practice Identification and Function Guide', file: 'C2_M1_Practice_Identification_Guide.pdf', kind: 'Reference',
        desc: 'Reading a plan set when the same practice has four names. Every practice, its synonyms, the function it performs, and what kills it during construction.' }
    ],
    2: [
      { title: 'Module 2 Action Card', file: 'C2_M2_Action_Card.pdf', kind: 'Action card',
        desc: 'Permits and manuals before you bid, the pre-construction meeting, the records to keep daily, and a clean closeout.' },
      { title: 'Permit and Manual Stack Worksheet', file: 'C2_M2_Permit_and_Manual_Stack.pdf', kind: 'Worksheet',
        desc: 'What triggers which permit, the manuals that govern at once, and the precedence order for when two governing documents disagree.' }
    ],
    3: [
      { title: 'Module 3 Action Card', file: 'C2_M3_Action_Card.pdf', kind: 'Action card',
        desc: 'Excavation safety, utility clearance, site protection, subgrade technique, and the conditions that mean stop and ask.' },
      { title: 'Soil and Material ASTM Specifications', file: 'C2_M3_Soil_ASTM_Specifications.pdf', kind: 'Reference',
        desc: 'The tables slide 139 points to. Which standard produces which number, how to read a sieve or organic matter report, and the weight-versus-volume trap that decides whether a mix is a sandbox or a bathtub.' },
      { title: 'Subgrade and Soil Acceptance Record', file: 'C2_M3_Subgrade_and_Soil_Acceptance_Record.pdf', kind: 'Field form',
        desc: 'The hold points between an open excavation and a practice that still works in twenty years, with the correction for a smeared or compacted bottom.' }
    ],
    4: [
      { title: 'Module 4 Action Card', file: 'C2_M4_Action_Card.pdf', kind: 'Action card',
        desc: 'Material acceptance on delivery, the order of build, protecting what you installed, and commissioning it.' },
      { title: 'BMP Construction Acceptance Criteria', file: 'C2_M4_BMP_Construction_Acceptance_Criteria.pdf', kind: 'Reference',
        desc: 'Every number from this module on one sheet: rain gardens, bioswales, permeable pavements and green roofs, plus material acceptance and the standards cited.' }
    ],
    5: [
      { title: 'Module 5 Action Card', file: 'C2_M5_Action_Card.pdf', kind: 'Action card',
        desc: 'The protection plan and submittals before mobilization, keeping equipment out, planning for weather, and working near utilities and sensitive ground.' },
      { title: 'Failure Prevention and Sequencing Guide', file: 'C2_M5_Failure_Prevention_and_Sequencing.pdf', kind: 'Reference',
        desc: 'The six ways these systems are killed during construction, each with its cause, its cost and what prevents it, plus utility clearances and the order of work.' }
    ],
    6: [
      { title: 'Module 6 Action Card', file: 'C2_M6_Action_Card.pdf', kind: 'Action card',
        desc: 'Assess before committing to a practice type, work with the space available, build without stopping the city, and hand over so it survives.' },
      { title: 'Retrofit Feasibility Worksheet', file: 'C2_M6_Retrofit_Feasibility_Worksheet.pdf', kind: 'Worksheet',
        desc: 'The four constraints that bind a retrofit, what the setting changes, where retrofits usually fit, and the programs that have done this at scale.' }
    ],
    7: [
      { title: 'Module 7 Action Card', file: 'C2_M7_Action_Card.pdf', kind: 'Action card',
        desc: 'The inspection schedule, verifying against the design, documentation that survives the handover, and training the people who keep it alive.' },
      { title: 'Post-Construction Inspection and Closeout Record', file: 'C2_M7_Inspection_and_Closeout_Record.pdf', kind: 'Field form',
        desc: 'Checks that apply to every practice, the test for each practice type, the two completions, and the documentation package without which maintenance cannot start.' }
    ],
    8: [
      { title: 'Module 8 Action Card', file: 'C2_M8_Action_Card.pdf', kind: 'Action card',
        desc: 'Decide on certification early, file the evidence as it is created, and document provenance where regional sourcing is claimed.' },
      { title: 'Certification Evidence File Index', file: 'C2_M8_Certification_Evidence_File.pdf', kind: 'Field form',
        desc: 'Opened at mobilization and filled as the work happens. What to file before, during and at completion, because buried-layer evidence cannot be recreated.' }
    ]
  },
  3: {
    1: [
      { title: 'Module 1 Action Card', file: 'C3_M1_Action_Card.pdf', kind: 'Action card',
        desc: 'Lifecycle stage, maintainable design, the twelve failure modes and permit-grade documentation, in working order.' },
      { title: 'Failure Mode and Lifecycle Reference', file: 'C3_M1_Failure_Mode_and_Lifecycle_Reference.pdf', kind: 'Reference',
        desc: 'The twelve failure modes with causes, the cascade of deferred maintenance, cost ranges and what a regulatory inspector checks.' }
    ],
    2: [
      { title: 'Module 2 Action Card', file: 'C3_M2_Action_Card.pdf', kind: 'Action card',
        desc: 'Seasonal tasks, sediment removal and disposal, vegetation measurement and triggers, and crew safety.' },
      { title: 'Seasonal Maintenance and Vegetation Monitoring Record', file: 'C3_M2_Seasonal_and_Vegetation_Monitoring_Record.pdf', kind: 'Field form',
        desc: 'One record per visit: seasonal tasks, sediment, transect, foliar score and NDVI, and the SITES triggers they set off.' }
    ],
    3: [
      { title: 'Module 3 Action Card', file: 'C3_M3_Action_Card.pdf', kind: 'Action card',
        desc: 'Arrive equipped, find the root cause, match the repair level, and prove the repair worked.' },
      { title: 'Diagnostic and Repair Decision Record', file: 'C3_M3_Diagnostic_and_Repair_Decision_Record.pdf', kind: 'Field form',
        desc: 'Carries a problem from field measurement through the Level 1, 2 or 3 repair decision to 30, 60 and 90 day checks.' }
    ],
    4: [
      { title: 'Module 4 Action Card', file: 'C3_M4_Action_Card.pdf', kind: 'Action card',
        desc: 'Modular checklists, performance targets, SOPs and O&M manuals, lifecycle funding and emergency planning.' },
      { title: 'Lifecycle Cost and Reserve Fund Worksheet', file: 'C3_M4_Lifecycle_Cost_and_Reserve_Fund_Worksheet.pdf', kind: 'Worksheet',
        desc: 'Forecasts 25 years of cost by phase and tests whether the reserve will cover major maintenance and renewal.' }
    ],
    5: [
      { title: 'Module 5 Action Card', file: 'C3_M5_Action_Card.pdf', kind: 'Action card',
        desc: 'Meet the MS4 permit, put maintenance in writing, fund maintenance not just installation, and respond when an HOA practice fails.' },
      { title: 'Maintenance Agreement and Funding Pathfinder', file: 'C3_M5_Maintenance_Agreement_and_Funding_Pathfinder.pdf', kind: 'Worksheet',
        desc: 'Checks a maintenance agreement against the required elements and records which funding routes apply.' }
    ],
    6: [
      { title: 'Module 6 Action Card', file: 'C3_M6_Action_Card.pdf', kind: 'Action card',
        desc: 'Adopt technology where it pays, design for variable storms and drought, and run the adaptive management cycle.' },
      { title: 'Climate Resilience and Technology Screening', file: 'C3_M6_Climate_Resilience_and_Technology_Screening.pdf', kind: 'Worksheet',
        desc: 'Screens a practice against the resilience specifications and tests whether a monitoring technology fits the program.' }
    ]
  }
  // cert 4: add the same way when its resources are ready
};

// Returns a signed URL valid for 60 seconds, or null if the user may not have it.
async function resourceUrl(sb, certNumber, file) {
  const { data, error } = await sb.storage
    .from('course-resources')
    .createSignedUrl(`cert${certNumber}/${file}`, 60);
  if (error || !data) return null;
  return data.signedUrl;
}

// Records that the user opened a resource. Best effort: never blocks the download.
async function recordResourceOpen(sb, certNumber, moduleNumber, file) {
  try {
    await sb.rpc('record_resource_open', {
      p_cert: certNumber, p_module: moduleNumber, p_file: file
    });
  } catch (e) { /* tracking is not worth failing a download over */ }
}

// Opens a resource: signs, records, and hands the user the file.
async function openResource(sb, certNumber, moduleNumber, file) {
  const url = await resourceUrl(sb, certNumber, file);
  if (!url) {
    alert('That file could not be opened. If you are enrolled in this certification, please sign out and back in, then try again.');
    return false;
  }
  recordResourceOpen(sb, certNumber, moduleNumber, file);
  window.open(url, '_blank', 'noopener');
  return true;
}
