import { Chip, DataTable, Note, Panel, PanelHead, Section, Stat } from "../components/ui";
import { githubScan } from "../data/githubScan";

const GAPS: { gap: string; exists: string; adds: string; paper: string }[] = [
  {
    gap: "Weather and attendance at event-week scale",
    exists:
      "Survey self-reports, marathon weather studies, and a monthly English LSOA panel (Smith et al. 2021); none carries an environmental term or event-week resolution.",
    adds: "A fixed-effects panel of weather against field size, with antecedent rainfall and warm spells.",
    paper: "P1",
  },
  {
    gap: "Course geometry as an explanatory variable",
    exists: "Marathon course elevation mentioned, usually as an unmodelled limitation.",
    adds: "Straightness, bend load, climb density, surface and lap structure for every event, and their price in seconds.",
    paper: "P2",
  },
  {
    gap: "Anticipation versus experience",
    exists: "Little. Weather is usually treated as realised, rarely as forecast — so anticipation is not identified.",
    adds: "Forecast error as an instrument: does a bad forecast suppress attendance even when the morning is fine?",
    paper: "P3",
  },
  {
    gap: "Retention with environmental exposure",
    exists: "Return-rate GLMMs with event size and green space (Gilburn 2023); no time-to-event model.",
    adds: "Discrete-time survival with course and weather covariates, and frailty for unobserved motivation.",
    paper: "P4",
  },
  {
    gap: "Catchment demography and the supply of events",
    exists:
      "Schneider et al. 2019/2020: 200 optimal English sites cut mean distance 4.65 → 3.43 km, though access is already slightly better in deprived areas. Preprint reports rate ratios 0.921 per km and 0.959 per IMD point. Cross-sectional; no weather, course or retention.",
    adds: "A founding-hazard model over small areas, separating demand from supply.",
    paper: "P5",
  },
  {
    gap: "Event-level survival",
    exists: "Not systematically studied in the literature we reviewed. Which events close, and why, is largely anecdote.",
    adds: "Closure hazard as a function of field trend, course, catchment and volunteer base.",
    paper: "P6",
  },
  {
    gap: "Weather-adjusted social value",
    exists: "WELLBY and SROI estimates (benefit–cost 16.7:1 to 98.5:1) with no adjustment for conditions.",
    adds: "A correction for the weather distribution of the evaluation period, with uncertainty propagated.",
    paper: "P7",
  },
  {
    gap: "Reproducibility under restricted data",
    exists: "Independent scrapers, incompatible schemas, no shared protocol.",
    adds: "A governance-first protocol with a synthetic benchmark corpus, so methods can be reviewed without redistributing data.",
    paper: "P8",
  },
];

const PAPERS = [
  {
    no: "P1",
    title: "The weather of a Saturday: eight years of parkrun fields",
    q: "How much of week-to-week attendance variation is weather, once event, season and trend are absorbed?",
    design: "Two-way FE panel · spline exposure · cluster-robust SE",
    target: "J Sports Sci",
    status: "protocol",
  },
  {
    no: "P2",
    title: "The geometry of five kilometres",
    q: "What do straightness, bend load and climb density cost, in seconds, across 2,000 courses?",
    design: "Between-event OLS + within-runner replication",
    target: "PLOS ONE",
    status: "protocol",
  },
  {
    no: "P3",
    title: "Does the forecast keep people home?",
    q: "Is attendance responding to expected weather or experienced weather — and can forecast error identify the difference?",
    design: "IV using forecast error · event-week panel",
    target: "BMC Public Health",
    status: "design",
  },
  {
    no: "P4",
    title: "Who comes back",
    q: "What predicts disengagement after a first parkrun, and does the course change the hazard?",
    design: "Discrete-time survival · shared frailty",
    target: "Scand J Med Sci Sports",
    status: "design",
  },
  {
    no: "P5",
    title: "The supply of free exercise",
    q: "Where do events get founded, and does deprivation predict supply as well as demand?",
    design: "Spatial founding hazard · small-area join",
    target: "Health & Place",
    status: "concept",
  },
  {
    no: "P6",
    title: "The life and death of a parkrun",
    q: "Which events close, and what predicts closure: field decline, course, or volunteer base?",
    design: "Event-level survival · competing risks",
    target: "Managing Sport & Leisure",
    status: "concept",
  },
  {
    no: "P7",
    title: "Weather-adjusted social value",
    q: "How much do WELLBY and SROI estimates move when participation conditions are accounted for?",
    design: "Economic evaluation · uncertainty propagation",
    target: "PLOS Glob Public Health",
    status: "concept",
  },
  {
    no: "P8",
    title: "A protocol for parkrun science",
    q: "How do you do reproducible research on data you are not allowed to redistribute?",
    design: "Data paper · synthetic benchmark · container",
    target: "Scientific Data",
    status: "draft",
  },
];

const REFS: { text: string; url?: string }[] = [
  { text: "parkrun Global. Annual Report 2025/26. 2026. 2,800+ events, 23 countries, 450,000 average weekly participation, 12m+ registrations.", url: "https://www.parkrun.com/about/the-organisation/annual-report" },
  { text: "parkrun. Scraping. Statement of policy and link to the Anti-Scraping Policy.", url: "https://www.parkrun.com/scraping" },
  { text: "parkrun. Terms and Conditions. Definition of Content, including participation data.", url: "https://www.parkrun.org.uk/terms-conditions/" },
  { text: "parkrun Research Board / Advanced Wellbeing Research Centre. Data access and code of conduct.", url: "https://awrcparkrunresearch.wordpress.com/parkrun-research-board-resources/" },
  { text: "Grunseit AC, Richards J, Reece L, Bauman A, Merom D. Evidence on the reach and impact of the social physical activity phenomenon parkrun: a scoping review. Prev Med Rep 2020;20:101231. doi:10.1016/j.pmedr.2020.101231", url: "https://doi.org/10.1016/j.pmedr.2020.101231" },
  { text: "Peterson B, Withers B, Hawke F, Spink M, Callister R, Chuter V. Outcomes of participation in parkrun, and factors influencing why and how often individuals participate: a systematic review of quantitative studies. J Sports Sci 2022;40(13):1486–1499. doi:10.1080/02640414.2022.2086522", url: "https://doi.org/10.1080/02640414.2022.2086522" },
  { text: "Reece LJ, Owen K, Graney M, Jackson C, Shields M, Turner G, Wellington C. Barriers to initiating and maintaining participation in parkrun. BMC Public Health 2022;22:83. doi:10.1186/s12889-022-12546-w", url: "https://doi.org/10.1186/s12889-022-12546-w" },
  { text: "Gilburn AS. Predictors of successful return to parkrun for first-time adult participants in Scotland. PLOS Glob Public Health 2023. doi:10.1371/journal.pgph.0001786", url: "https://doi.org/10.1371/journal.pgph.0001786" },
  { text: "Pedlar CR, Myrissa K, Barry M, Khwaja IG, Simpkin AJ, Newell J, Scarrott C, Whyte GP, Kipps C, Baggish AL. Medical encounters at community-based physical activity events (parkrun) in the UK. Br J Sports Med 2021;55(24):1420. doi:10.1136/bjsports-2021-104256", url: "https://doi.org/10.1136/bjsports-2021-104256" },
  { text: "Stevinson C, Hickson M. Changes in physical activity, weight and wellbeing outcomes among attendees of a weekly mass participation event: a prospective 12-month study. J Public Health 2019;41(4):807. doi:10.1093/pubmed/fdy178", url: "https://doi.org/10.1093/pubmed/fdy178" },
  { text: "Rousham O, Quirk H, Goyder E, Smith RA. The long-term effect of the coronavirus pandemic on parkrun participation: an interrupted time series analysis. BMC Public Health 2024;24(1). doi:10.1186/s12889-024-20420-0", url: "https://doi.org/10.1186/s12889-024-20420-0" },
  { text: "Haake S, Quirk H, Bullas A, et al. The impact of parkrun on life satisfaction and its cost-effectiveness: a six-month study of parkrunners in the United Kingdom. PLOS Glob Public Health 2024;4(10):e0003580. doi:10.1371/journal.pgph.0003580", url: "https://doi.org/10.1371/journal.pgph.0003580" },
  { text: "Grunseit AC, Huang B-H, Merom D, Cranney L, Bauman A, Rogers K. Coming back for more: individual participation patterns in the physical activity initiative parkrun in Australia. Health Promot Int 2024;39(4):daae098. doi:10.1093/heapro/daae098", url: "https://doi.org/10.1093/heapro/daae098" },
  { text: "Ely MR, Cheuvront SN, Roberts WO, Montain SJ. Impact of weather on marathon-running performance. Med Sci Sports Exerc 2007;39(3):487–493. doi:10.1249/mss.0b013e31802d3aba", url: "https://doi.org/10.1249/mss.0b013e31802d3aba" },
  { text: "El Helou N, Tafflet M, Berthelot G, et al. Impact of environmental parameters on marathon running performance. PLOS ONE 2012;7(5):e37407. doi:10.1371/journal.pone.0037407", url: "https://doi.org/10.1371/journal.pone.0037407" },
  { text: "Maffetone PB, Malcata R, Rivera I, Laursen PB. The Boston Marathon versus the World Marathon Majors. PLOS ONE 2017;12(9):e0184024. doi:10.1371/journal.pone.0184024", url: "https://doi.org/10.1371/journal.pone.0184024" },
  { text: "Weiss K, Valero D, Villiger E, Scheer V, Thuany M, Aidar FJ, et al. Associations between environmental factors and running performance: an observational study of the Berlin Marathon. PLOS ONE 2024;19(10):e0312097. doi:10.1371/journal.pone.0312097", url: "https://doi.org/10.1371/journal.pone.0312097" },
  { text: "Wang S, Gao M, Xiao X, Jiang X, Luo J. Wasted efforts of elite marathon runners under a warming climate primarily due to atmospheric oxygen reduction. npj Clim Atmos Sci 2024;7(1). doi:10.1038/s41612-024-00637-x", url: "https://doi.org/10.1038/s41612-024-00637-x" },
  { text: "parkrun Support. 4.5 Age grading. Notes that grading makes no allowance for weather or terrain and that the tables are not published.", url: "https://support.parkrun.com/hc/en-us/articles/200565263-4-5-Age-grading" },
  { text: "Open-Meteo. Historical Weather API (ERA5, ERA5-Land), CC-BY 4.0.", url: "https://open-meteo.com/en/docs/historical-weather-api" },
  { text: "OpenStreetMap Foundation. Copyright and licence (ODbL).", url: "https://www.openstreetmap.org/copyright" },
  { text: "Schneider PP, Smith RA, Bullas AM, Bayley T, Haake SSJ, Brennan A, Goyder E. Where should new parkrun events be located? Modelling the potential impact of 200 new events on geographical and socioeconomic inequalities in access and participation. medRxiv 2019 (preprint). doi:10.1101/19004143 — cited as prior art only; no data or code from it is redistributed here.", url: "https://doi.org/10.1101/19004143" },
  { text: "Schneider PP, Smith RA, Bullas AM, Quirk H, Bayley T, Haake SJ, Brennan A, Goyder E. Multiple deprivation and geographic distance to community physical activity events — achieving equitable access to parkrun in England. Public Health 2020;189:48–53. doi:10.1016/j.puhe.2020.09.002", url: "https://doi.org/10.1016/j.puhe.2020.09.002" },
  { text: "Smith RA, Schneider PP, Cosulich R, Quirk H, Bullas AM, Haake SJ, Goyder E. Socioeconomic inequalities in distance to and participation in a community-based running and walking activity: a longitudinal ecological study of parkrun 2010 to 2019. Health Place 2021;71:102626. doi:10.1016/j.healthplace.2021.102626", url: "https://doi.org/10.1016/j.healthplace.2021.102626" },
  { text: "Smith RA, Schneider P, Bullas A, Haake S, Quirk H, Cosulich R, Goyder E. Does ethnic density influence community participation in mass participation physical activity events? The case of parkrun in England. Wellcome Open Res 2020;5:9. doi:10.12688/wellcomeopenres.15657.2", url: "https://doi.org/10.12688/wellcomeopenres.15657.2" },
  { text: "Schneider P, Smith R. Open Research Case Study: Creating new data with parkrun. University of Sheffield ORDA, 2021. doi:10.15131/shef.data.16628989", url: "https://doi.org/10.15131/shef.data.16628989" },
  { text: "Zhang L. Parkrun Data Scraper. GitHub, 2024. MIT licence, code only; no data files committed. Recorded as a counter-example on data access, not used as a source: no route described there is used by this project.", url: "https://github.com/leoz0214/Parkrun-Data-Scraper" },
  { text: "Grunseit Anne C, Huang Bo-Huei, Merom Dafna et al. Patterns and Correlates of Participation in a Weekly Mass Participation Physical Activity Event, parkrun, in Australia, 2011–2020. Journal of Physical Activity and Health 2024;21(2):155-163. doi:10.1123/jpah.2023-0532", url: "https://doi.org/10.1123/jpah.2023-0532" },
  { text: "Gilburn Andre S. New Parkrunners Are Slower and the Attendance Gender Gap Narrowing Making Parkrun More Inclusive. International Journal of Environmental Research and Public Health 2023;20(4):3602. doi:10.3390/ijerph20043602", url: "https://doi.org/10.3390/ijerph20043602" },
  { text: "Tojo Shusuke, Kinugasa Takuto, Hino Kimihiro. Venue Attributes and Participation Patterns of parkrun in Japan. Reports of the City Planning Institute of Japan 2024;23(2):286. doi:10.11361/reportscpij.23.2_286", url: "https://doi.org/10.11361/reportscpij.23.2_286" },
  { text: "Hodgson James R, Chapman Lee, Pope Francis D. Amateur runners more influenced than elite runners by temperature and air pollution during the UK's Great North Run half marathon. Science of The Total Environment 2022;842:156825. doi:10.1016/j.scitotenv.2022.156825", url: "https://doi.org/10.1016/j.scitotenv.2022.156825" },
  { text: "Meixner Benedikt, Sperlich Billy. Modeling Marathon Performance on the Basis of Course and Weather: Evidence from the World Marathon Majors. Journal of Applied Physiology 2026. doi:10.1152/japplphysiol.90261.2026", url: "https://doi.org/10.1152/japplphysiol.90261.2026" },
  { text: "Knechtle Beat, Valero David, Villiger Elias et al. Trends in Weather Conditions and Performance by Age Groups Over the History of the Berlin Marathon. Frontiers in Physiology 2021;12. doi:10.3389/fphys.2021.654544", url: "https://doi.org/10.3389/fphys.2021.654544" },
  { text: "Snyder Kristine Lynne, Hoogkamer Wouter, Triska Christoph et al. Effects of course design (curves and elevation undulations) on marathon running performance: a comparison of Breaking 2 in Monza and the INEOS 1:59 Challenge in Vienna. Journal of Sports Sciences 2020;39(7):754-759. doi:10.1080/02640414.2020.1843820", url: "https://doi.org/10.1080/02640414.2020.1843820" },
  { text: "Knechtle Beat, Di Gangi Stefania, Rüst Christoph Alexander et al. The role of weather conditions on running performance in the Boston Marathon from 1972 to 2018. PLOS ONE 2019;14(3):e0212797. doi:10.1371/journal.pone.0212797", url: "https://doi.org/10.1371/journal.pone.0212797" },
  { text: "Lara Beatriz, Salinero Juan Jos, Del Coso Juan. Altitude is Positively Correlated to Race Time during the Marathon. High Altitude Medicine & Biology 2014;15(1):64-69. doi:10.1089/ham.2013.1060", url: "https://doi.org/10.1089/ham.2013.1060" },
  { text: "Inoue Koshiro, Yamaguchi Akihiko, Nabekura Yoshiharu et al. Temperature‐driven modulation of factors influencing full‐Marathon time in male recreational runners. Physiological Reports 2026;14(17). doi:10.14814/phy2.71096", url: "https://doi.org/10.14814/phy2.71096" },
  { text: "Llewellyn Tamra L, Maceri Rachel M. The effects of air temperature on marathon finishing time in elite and average runners. Journal of Sports Sciences 2025;43(16):1587-1594. doi:10.1080/02640414.2025.2513167", url: "https://doi.org/10.1080/02640414.2025.2513167" },
  { text: "Weiss Katja, Valero David, Villiger Elias et al. Relationship between running performance and weather in elite marathoners competing in the New York City Marathon. Scientific Reports 2022;12(1). doi:10.1038/s41598-022-25901-z", url: "https://doi.org/10.1038/s41598-022-25901-z" },
  { text: "Vihma Timo. Effects of weather on the performance of marathon runners. International Journal of Biometeorology 2009;54(3):297-306. doi:10.1007/s00484-009-0280-x", url: "https://doi.org/10.1007/s00484-009-0280-x" },
  { text: "ELY MATTHEW R, MARTIN DAVID E, CHEUVRONT SAMUEL N et al. Effect of Ambient Temperature on Marathon Pacing Is Dependent on Runner Ability. Medicine & Science in Sports & Exercise 2008;40(9):1675-1680. doi:10.1249/mss.0b013e3181788da9", url: "https://doi.org/10.1249/mss.0b013e3181788da9" },
  { text: "Leslie Eric, Ducharme Jeremy B, Coffey Preslie et al. Pacing and heat stress independently and differentially effect elite marathon performance. Sport Sciences for Health 2023;19(1):359-367. doi:10.1007/s11332-022-01034-8", url: "https://doi.org/10.1007/s11332-022-01034-8" },
  { text: "Weiss K, Valero D, Villiger E et al. Temperature and barometric pressure are related to running speed and pacing of the fastest runners in the Berlin Marathon. European Review for Medical and Pharmacological Sciences 2022;26(12). doi:10.26355/eurrev_202206_29054", url: "https://doi.org/10.26355/eurrev_202206_29054" },
  { text: "Vernon Tim, Ruddock Alan, Gregory Maxine. Performance and Thermal Perceptions of Runners Competing in the London Marathon: Impact of Environmental Conditions. International Journal of Environmental Research and Public Health 2021;18(16):8424. doi:10.3390/ijerph18168424", url: "https://doi.org/10.3390/ijerph18168424" },
  { text: "Knechtle Beat, McGrath Carlyn, Goncerz Olivia et al. The Role of Environmental Conditions on Master Marathon Running Performance in 1,280,557 Finishers the ‘New York City Marathon’ From 1970 to 2019. Frontiers in Physiology 2021;12. doi:10.3389/fphys.2021.665761", url: "https://doi.org/10.3389/fphys.2021.665761" },
  { text: "Nikolaidis Pantelis T., Di Gangi Stefania, Chtourou Hamdi et al. The Role of Environmental Conditions on Marathon Running Performance in Men Competing in Boston Marathon from 1897 to 2018. International Journal of Environmental Research and Public Health 2019;16(4):614. doi:10.3390/ijerph16040614", url: "https://doi.org/10.3390/ijerph16040614" },
  { text: "Weiss Katja, Valero David, Villiger Elias et al. The Influence of Environmental Conditions on Pacing in Age Group Marathoners Competing in the “New York City Marathon”. Frontiers in Physiology 2022;13. doi:10.3389/fphys.2022.842935", url: "https://doi.org/10.3389/fphys.2022.842935" },
  { text: "Haake S, Kelley J, Copeland R, Quirk H. The impact of parkrun on inactive populations in the UK. SHU Research Data Archive (SHURDA), 2018. doi:10.17032/shu-180001. Dataset record; the single file is request-only and marked waiting for confirmation for parkrun I.P.", url: "https://doi.org/10.17032/shu-180001" },
  { text: "RunRepeat with the International Association of Athletics Federations. The State of Running 2019. 107.9 million race results, ~70,000 events, 193 countries, 1986-2018; parkrun excluded by design; tables published in an article, with no dataset download or reuse licence.", url: "https://runrepeat.com/state-of-running" },
  { text: "Haake S, Quirk H, Bullas A. The health benefits of volunteering at a free, weekly, 5 km event in the UK: a cross-sectional study of volunteers at parkrun. PLOS Global Public Health 2022;2(2):e0000138. doi:10.1371/journal.pgph.0000138", url: "https://doi.org/10.1371/journal.pgph.0000138" },
  { text: "Haake S, Bullas A. parkrun UK Results 2024 19 July 2025. SHU Research Data Archive (SHURDA), 2025. doi:10.17032/shu-0000000275. Subset of the 2024 UK survey; dual ownership between parkrun and Sheffield Hallam; released only on a data-sharing agreement.", url: "https://doi.org/10.17032/shu-0000000275" },
  { text: "Hashiri.AI (Glasp Inc.). Average 5K, 10K, half and marathon times by age and sex. Secondary aggregation of RunRepeat/IAAF figures; no dataset, DOI or licence stated for any row. Recorded as an example of an untraceable table, not used as a source.", url: "https://hashiri.ai/knowledge/average-running-times" },
  { text: "RunRepeat with the IAAF. 133 stats on 5K running races in the US. 2019, updated 2023. Printed tables \"female finish times by age group 5k us\" and \"male finish times 5K US\", 2018 column transcribed. Parkrun excluded by design; reuse permitted with a link to the source.", url: "https://runrepeat.com/the-us-5k-stats-page" },
  { text: "Abelman D. Analysing Parkrun data using R (blog, 13 January 2015). Single-week t-test comparison of two courses and a paired pre/post-Christmas test; states its identifying assumption and that scraping is forbidden. Grey literature, recorded as prior art, not used as evidence.", url: "https://davidabelman.wordpress.com/2015/01/13/analysing-parkrun-data-using-r/" },
  { text: "Kerr M. parkrun-results-analytics (GitHub, 2023, MIT). Jupyter notebooks for single-event plots: position vs time, finishers per minute, finishers and volunteers with a rolling average, male/female record progression. Descriptive only, not vendored.", url: "https://github.com/martin-kerr/parkrun-results-analytics" },
  { text: "Barraud J. Basic statistics with Parkrun data (blog, 18 June 2016). Six Leeds/Bradford events on one Saturday each: descriptive distributions, t-tests on finish time and age grade, and a five-per-age-category resampling check. Prior art only; companion code carries no licence, nothing reused.", url: "https://josephbarraud.dev/legacy/basic-statistics-with-parkrun-data.html" },

  { text: "parkrun. Changes to statistics on the parkrun websites. 8 February 2024. Announcement withdrawing attendance records, course records, fastest finishers, most first finishes and age-graded/category records, while keeping event results pages, emails and profiles.", url: "https://www.parkrun.com/blog/news/2024/02/08/changes-to-statistics-on-the-parkrun-websites/" },
  { text: "GitHub. REST API documentation: search repositories and rate limits. Used for the systematic scan of parkrun scrapers and datasets on 7 December 2026.", url: "https://docs.github.com/en/rest" },];

export function Programme() {
  return (
    <Section
      id="programme"
      index="10"
      eyebrow="The programme"
      title={
        <>
          Eight papers.
          <br />
          One dataset. <em>No overclaiming.</em>
        </>
      }
      lede="A research programme is a sequence of claims that can each fail. This is what the sequence looks like — with the gap it fills, the design that could falsify it, and where it would go."
    >
      <Panel>
        <PanelHead
          title="Gap analysis"
          sub="What the literature has, what it does not, and which paper closes it."
          right={<Chip kind="measured" />}
        />
        <div className="gap-table">
          <DataTable
            columns={["Gap", "What exists", "What this adds", ""]}
            rows={GAPS.map((g) => [
              <strong style={{ fontWeight: 500 }}>{g.gap}</strong>,
              <span className="muted">{g.exists}</span>,
              g.adds,
              <span className="mono" style={{ color: "var(--accent)" }}>{g.paper}</span>,
            ])}
          />
        </div>
        <div className="gap-cards">
          {GAPS.map((g) => (
            <div className="gap-card" key={g.gap}>
              <div className="gap-card__head">
                <strong>{g.gap}</strong>
                <span className="mono" style={{ color: "var(--accent)" }}>{g.paper}</span>
              </div>
              <div className="gap-card__row">
                <span className="gap-card__label">Exists</span>
                <span className="muted">{g.exists}</span>
              </div>
              <div className="gap-card__row">
                <span className="gap-card__label">Adds</span>
                <span>{g.adds}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className="papers" style={{ marginTop: 18 }}>
        {PAPERS.map((p) => (
          <article className="paper" key={p.no}>
            <div className="spread">
              <span className="paper__no">{p.no}</span>
              <span className="pill">{p.status}</span>
            </div>
            <h3 className="paper__title">{p.title}</h3>
            <p className="paper__q">{p.q}</p>
            <div className="paper__foot">
              <span>{p.design}</span>
              <span>{p.target}</span>
            </div>
          </article>
        ))}
      </div>

      <Panel style={{ marginTop: 18 }}>
        <PanelHead
          title="The scraper ecosystem, counted"
          sub="GitHub repository search for parkrun scraping and data, 7 December 2026. Each repository classified from its own README and file tree."
          right={<Chip kind="measured" />}
        />
        <div className="grid grid--4 grid--stats" style={{ gap: 18 }}>
          <Stat value={githubScan.repositoriesReturned} label="unique repositories" note="seven recorded queries" provenance="measured" />
          <Stat value={githubScan.analytic} label="scraper or dataset repos" note="after README check" provenance="measured" />
          <Stat value={githubScan.withCommittedData} label="meet the data test" note="of the 81 analytic repos" provenance="measured" />
          <Stat value={githubScan.withoutLicence} label="carry no licence" note="of the analytic set" provenance="measured" />
        </div>
        <p className="note" style={{ marginTop: 12 }}>
          Inclusion required parkrun in the repository name or description, or in the first 1,200 characters
          of its README. That 1,200-character threshold was chosen during adjudication, after the borderline
          repositories had been reviewed; it was not fixed in advance, and every repository it excluded is
          listed with its reason. <span className="mono">NOASSERTION</span> is counted as a licence, not as
          an absence of one: GitHub returns it when a licence file exists but cannot be identified.
        </p>
        <p className="note" style={{ marginTop: 8 }}>
          {githubScan.withRecords} of those {githubScan.withCommittedData} hold a file that can carry parkrun
          records; the remainder pass the test on a dependency lockfile or a test fixture, as the size and row
          columns in the write-up show.
        </p>
        <p className="note" style={{ marginTop: 8 }}>
          {githubScan.createdAfterCutoff} of the {githubScan.analytic} were created after parkrun withdrew its
          record pages on 8 February 2024, and {githubScan.pushedAfterCutoff} have been pushed to since.
          Method, the full repository table and the threats to validity are in{" "}
          <span className="mono">docs/github-parkrun-scan.md</span>; the raw record is{" "}
          <span className="mono">docs/github-parkrun-scan.json</span>;{" "}
          <span className="mono">tools/qa-github-scan.mjs</span> recomputes every count.
        </p>
      </Panel>

      <div className="grid grid--2" style={{ marginTop: 18 }}>
        <Panel tone="dark">
          <PanelHead title="Statistical analysis plan" sub="Fixed before the data arrives, so the analysis cannot be chosen after the fact." />
          <div className="stack" style={{ gap: 14 }}>
            <div>
              <div className="stat__label" style={{ color: "var(--deep-text)" }}>Estimands</div>
              <p className="note" style={{ marginTop: 6 }}>
                E1 attendance elasticity with respect to temperature, rain and wind; E2 the price of
                course geometry in seconds; E3 the effect of forecast error on attendance; E4 the
                hazard of disengagement; E5 the founding and closure hazards. Each pre-specified with
                its population, exposure contrast and time horizon.
              </p>
            </div>
            <div>
              <div className="stat__label" style={{ color: "var(--deep-text)" }}>Models</div>
              <p className="note" style={{ marginTop: 6 }}>
                Event and week fixed effects for E1; negative-binomial counts with a population offset
                as a robustness check against the log-rate specification; restricted cubic splines with
                knots fixed a priori; multilevel models with random intercepts for event and country;
                Kaplan–Meier and Cox for E4 with a shared frailty term; discrete-time hazard for E5.
              </p>
            </div>
            <div>
              <div className="stat__label" style={{ color: "var(--deep-text)" }}>Inference</div>
              <p className="note" style={{ marginTop: 6 }}>
                Two-way clustered standard errors (event and week) where both dimensions matter; for
                the archive panel the effective weather clusters are countries, so weather models
                cluster at country level with a wild bootstrap and report the effective cluster count;
                Benjamini–Hochberg control within pre-specified families; all estimates reported with
                95% intervals, never stars alone.
              </p>
            </div>
            <div>
              <div className="stat__label" style={{ color: "var(--deep-text)" }}>Sensitivity</div>
              <p className="note" style={{ marginTop: 6 }}>
                Course-score weights perturbed; ascent threshold varied between 1 and 3 m; knot
                placement varied; suspension period handled by event number rather than calendar week;
                complete-case vs multiple imputation compared and the difference reported.
              </p>
            </div>
          </div>
        </Panel>

        <div className="stack">
          <Panel>
            <PanelHead title="Governance, in plain terms" />
            <ul className="stack" style={{ gap: 9, fontSize: 12.5, color: "var(--muted)" }}>
              <li>No requests to parkrun&rsquo;s live site and no redistribution of results pages. Every real number comes from an Internet Archive capture, with its original URL and capture timestamp recorded.</li>
              <li>The 2025 archive harvest stands at 14 events and 24 weeks (12,688 de-identified rows). That is a cross-section, not a panel: it cannot support the within-panel return hazard, nothing from it is published, and the real-data section remains the four-event sample.</li>
              <li>Individual-level data is de-identified at ingestion: names, clubs and barcodes are never stored, and linked appearances use a salted key that stays in the analysis environment.</li>
              <li>The site publishes aggregates and banded distributions only; cells below k = 10 are suppressed at export, so no published table can re-identify anyone.</li>
              <li>The Research Board route is recorded as not pursued for this phase. Papers state that, and the archive-derived method is disclosed wherever these data are used.</li>
              <li>The programme runs a documented quality system aligned to ISO 9001:2015 — manual, procedures, work instructions, registers, records and automated gates that refuse a release. It is <strong>aligned, not certified</strong>, and the site claims no certification.</li>
              <li>parkrun written as one word, lower-case, per its brand rules; pre-registration on OSF, with the analysis code frozen alongside the plan.</li>
            </ul>
          </Panel>

          <Panel>
            <PanelHead title="Known limitations" />
            <ul className="stack" style={{ gap: 8, fontSize: 12.5, color: "var(--muted)" }}>
              <li>Event-level counts cannot see compositional change.</li>
              <li>Between-event course estimates are confounded by selection and geography.</li>
              <li>Reanalysis weather is a grid cell, not a park; coastal and valley events are modelled less well.</li>
              <li>Suspension and reopening make any long trend a structural-break problem.</li>
              <li>Outside the real-data section, every figure here is simulated; the estimators are real, the observations are not. The four sampled events are the exception, and they are labelled measured.</li>
              <li>One archived week for stpeters (2025-02-08, 537 rows) was overwritten before the harvester merged by date and has not been recovered; the archive refused the retry. The harvest totals exclude it, so they are not a complete season.</li>
            </ul>
          </Panel>

          <div className="grid grid--3">
            <Stat value="5" label="pre-specified estimands" provenance="derived" />
            <Stat value="8" label="papers" provenance="derived" />
            <Stat value="0" label="parkrun records redistributed" provenance="measured" />
          </div>
        </div>
      </div>

      <Panel style={{ marginTop: 18 }}>
        <PanelHead title="References"           sub="Peer-reviewed articles and primary documentation. Preprint entries are labelled as such; the evidence table behind this list is in docs/literature-review.md." />
        <div className="refs">
          {REFS.map((r, i) => (
            <div className="ref" key={i}>
              <span className="ref__no">{String(i + 1).padStart(2, "0")}</span>
              <span>
                {r.text}
                {r.url && (
                  <>
                    {" "}
                    <a href={r.url} target="_blank" rel="noreferrer">
                      {r.url.replace(/^https?:\/\//, "")}
                    </a>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <Note>
        The review&apos;s search is a published record, not an intention. Eight strings were run on
        7 December 2026 against four open APIs — PubMed E-utilities, Europe PMC, OpenAlex and
        Crossref — returning 1,177 records. 464 duplicates were removed, 713 screened, 591
        excluded at title, 122 assessed and 34 included. Strings, hit counts, exclusion reasons
        and the PRISMA flow are in <span className="mono">docs/search-protocol.md</span>, generated
        from <span className="mono">docs/search-protocol.json</span> by{" "}
        <span className="mono">tools/run-search-protocol.mjs</span>; the stage-2 decisions are in{" "}
        <span className="mono">tools/search-adjudication.json</span>, keyed by DOI. The evidence
        table, gap analysis and build plan live in{" "}
        <span className="mono">docs/literature-review.md</span> and{" "}
        <span className="mono">docs/plan.md</span>. The protocol is not registered on PROSPERO;
        the executed record is what would be lodged. Google Scholar was not searched: it has no
        credential-free API and automating it breaches its terms, so instead of an estimate the
        strings are published in full — a reader with institutional access can port them unchanged.
      </Note>
    </Section>
  );
}
