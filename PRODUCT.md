# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary — Recruiters & hiring managers:** Evaluating a candidate quickly (target: under 10 seconds) to confirm role fit, availability, resume access, and top project outcomes.
- **Secondary — Freelance / contract clients:** Assessing capability to scope and deliver projects, and initiating a structured inquiry.
- **Secondary — Technical peers & engineers:** Inspecting system thinking, data models, architecture trade-offs, and implementation discipline.

## Product Purpose

A personal developer portfolio that helps the owner land a full-time engineering role (primary) while supporting select freelance inquiries (secondary). Success means a busy recruiter can understand identity, availability, and top outcomes within 10 seconds on the default page, while deeper reviewers can inspect system architecture, data models, and engineering trade-offs on demand.

## Positioning

"Simple by default, system-deep on demand": instead of forcing every visitor through a dense developer-only gimmick or a shallow brochure, the portfolio opens as a fast, scannable single-page overview and reveals optional depth—audience-tailored views, a keyboard command palette, a reversible admin-system console, and structured system-teardown case studies—without ever blocking the primary scan path.

## Operating Context

- Reviewed across desktop browsers (recruiter screening, engineering deep-dives) and mobile browsers (quick link shares from resumes, LinkedIn, or messages).
- Distributed as a static website (no backend required for content delivery or inquiry staging).
- All portfolio copy, projects, stack schema, experience changelog, and contact links are maintained in a single data file (`data/portfolio.json`) so content can be updated without editing UI code.

## Capabilities and Constraints

- **Default scroll view:** Persistent top bar (name, availability status, resume download, contact action), value-statement hero with two CTAs, top 3 projects with outcomes and case-study links, relationship/schema-style stack map, versioned changelog experience history, and a structured "New request" contact ticket.
- **Optional depth (non-blocking):** Command palette (`Ctrl/Cmd + K`), audience toggle (`Recruiter` default / `Client` / `Developer`), one-click reversible "Explore as system" mode (sidebar on desktop, bottom nav on mobile, filterable projects table, detail inspector), and system-teardown case studies (problem, ERD/data model, architecture, key decisions & trade-offs, outcome).
- **Technical constraints:** Plain HTML, CSS, and vanilla ES-module JavaScript; fast load with no heavy runtime frameworks; single JSON data source (`data/portfolio.json`); light and dark themes; full keyboard navigation and responsive mobile behavior (never a squeezed sidebar).
- **Content constraints:** No fake testimonials, invented vanity metrics, lorem ipsum, or emoji bullets.

## Evidence on Hand

- **Open / Pending replacement:** The owner is still gathering real profile details (name, title, location, value statement), 2–3 real project writeups and system teardowns, experience entries, stack details, contact links, and a final resume PDF.
- **Current placeholders:** `data/portfolio.json` and `assets/resume.pdf` hold clearly marked temporary placeholder entries so the full site can be reviewed before real content is dropped in. Future work must preserve this honesty and never fabricate proof, testimonials, or metrics.

## Product Principles

1. **10-second clarity first:** The default view always prioritizes immediate scannability for recruiters; depth features remain strictly opt-in.
2. **Reversible depth:** Entering power-user views (system console, command palette, case-study drawer) is always one click or one keypress away from returning to the default experience.
3. **Truth over decoration:** Outcomes, inventory counts, and architecture teardowns reflect real or explicitly marked placeholder facts—never invented numbers or marketing fluff.
4. **Content separated from presentation:** Updating personal data, projects, or experience requires editing only `data/portfolio.json` and `assets/resume.pdf`.
5. **Respect user context:** Support desktop and mobile ergonomics, keyboard workflows, light/dark environments, and reduced-motion preferences natively.

## Accessibility & Inclusion

- Target standard: WCAG 2.1 AA (color contrast ≥ 4.5:1 for normal text and ≥ 3:1 for large text across both light and dark themes).
- Full keyboard navigability with visible focus rings, skip-to-content link, semantic landmarks, accessible dialog/listbox roles, and `prefers-reduced-motion` support.
