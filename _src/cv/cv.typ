// Song Uylong — CV. Build: typst compile _src/cv/cv.typ assets/Song_Uylong_CV.pdf
#let navy = rgb("#0b2545")
#let navy-2 = rgb("#16366a")
#let accent = rgb("#ff5a1f")
#let lime = rgb("#d9ff3f")
#let ink = rgb("#1b2430")
#let muted = rgb("#5f6b7a")
#let rule-c = rgb("#dfe4ea")
#let soft = rgb("#f6f8fb")
#let side-w = 64mm
#let side-txt = rgb("#dbe4f2")
#let side-muted = rgb("#9fb1cc")

#set document(title: "Song Uylong — Full-Stack Developer", author: "Song Uylong")
#set page(paper: "a4", margin: 0pt,
  background: place(left + top, rect(width: side-w, height: 100%, fill: navy)))
#set text(font: "Inter", size: 8.8pt, fill: ink, lang: "en")
#set par(leading: 0.56em, spacing: 0.6em)

// ---------- building blocks ----------
#let side-head(t) = {
  v(12pt)
  text(7.6pt, weight: 700, fill: lime, tracking: 0.14em, upper(t))
  v(-3pt)
  line(length: 100%, stroke: 0.5pt + navy-2.lighten(20%))
  v(3pt)
}
#let main-head(t, note: none) = {
  v(16pt)
  grid(columns: (auto, auto, 1fr), column-gutter: 7pt, align: horizon,
    text(9.4pt, weight: 800, fill: navy, tracking: 0.12em, upper(t)),
    if note != none { text(7.8pt, style: "italic", fill: muted, note) } else { [] },
    line(length: 100%, stroke: 0.7pt + rule-c))
  v(5pt)
}
#let chip(t) = box(inset: (x: 5pt, y: 2.6pt), radius: 3pt, fill: navy-2, text(7.6pt, fill: side-txt, t))
#let chips(..xs) = xs.pos().map(chip).join(h(3pt))
#let skill-label(t) = text(7.2pt, weight: 700, fill: side-muted, tracking: 0.08em, upper(t))
#let metric(n, l) = block(below: 8pt, height: 28pt)[
  #text(15pt, weight: 800, fill: white)[#n]
  #v(2pt, weak: true)
  #block(text(7.2pt, fill: side-muted)[#l])
]
#let contact(label, body) = block(below: 6pt)[
  #set par(leading: 0.32em)
  #text(6.8pt, weight: 700, fill: side-muted, tracking: 0.1em, upper(label)) \
  #text(8.2pt, fill: white, body)
]

#let role(title, org, when, where, points, logo: none, url: none, stack: none) = block(breakable: false, below: 10pt)[
  #grid(columns: (22pt, 1fr, auto), column-gutter: 8pt, row-gutter: 3.5pt,
    grid.cell(rowspan: 2, align: horizon,
      if logo != none { box(width: 22pt, height: 22pt, radius: 4pt, clip: true, fill: white, stroke: 0.5pt + rule-c,
        image("logos/" + logo + ".png", width: 100%, height: 100%, fit: "contain")) }),
    text(10pt, weight: 700, fill: navy)[#title], text(8pt, weight: 600, fill: accent)[#when],
    text(8.8pt, weight: 600, fill: ink)[#if url != none [#link(url)[#org]] else [#org]], text(7.8pt, fill: muted)[#where])
  #v(-3pt)
  #set list(marker: text(fill: accent, weight: 700)[▸], indent: 0pt, body-indent: 5pt, spacing: 3.5pt)
  #pad(left: 30pt)[#for p in points [- #p]]
  #if stack != none [#v(1pt) #text(7.6pt, fill: muted)[#stack]]
]

#let project(title, tag, body, stack, url: none, label: none) = {
  let card = block(breakable: false, below: 0pt,
    width: 100%, inset: 8pt, radius: 4pt, stroke: 0.6pt + rule-c, fill: soft)[
    #set par(leading: 0.45em)
    #text(9.4pt, weight: 700, fill: navy)[#title] \
    #text(7pt, weight: 700, fill: accent, tracking: 0.08em)[#upper(tag)] \
    #body \
    #text(7.4pt, fill: muted)[#stack]
    #if url != none [ \ #text(7.4pt, weight: 600, fill: navy)[#if label != none [#label] else [#url] ↗]]
  ]
  // the whole card is the link
  if url != none { link("https://" + url, card) } else { card }
}

#let award(title, when, body) = block(below: 10pt)[
  #set par(leading: 0.32em)
  #text(8.2pt, weight: 700, fill: white)[#title] \
  #text(7.2pt, weight: 600, fill: lime)[#when]
  #if body != [] [ \ #text(7.5pt, fill: side-txt)[#body]]
]
#let edu(school, degree, when, note) = block(below: 10pt)[
  #set par(leading: 0.32em)
  #text(8.4pt, weight: 700, fill: white)[#school] \
  #text(7.8pt, fill: side-txt)[#degree] \
  #text(7.2pt, weight: 600, fill: lime)[#when]#if note != none [ #text(7.2pt, fill: side-muted)[· #note]]
]

#let sheet(side, main) = grid(columns: (side-w, 1fr),
  block(width: side-w, height: 297mm, inset: (x: 9mm, top: 12mm, bottom: 10mm), side),
  block(width: 100%, height: 297mm, inset: (left: 9mm, right: 11mm, top: 12mm, bottom: 10mm), main))

// ======================= PAGE 1 =======================
#sheet([
  #align(center)[
    #box(width: 38mm, height: 38mm, radius: 50%, clip: true, stroke: 2pt + lime,
      image("photo.png", width: 100%, height: 100%, fit: "cover"))
  ]

  #side-head("Contact")
  #contact("Email", link("mailto:uylongsong@gmail.com")[uylongsong\@gmail.com])
  #contact("Portfolio", link("https://portfolio.uylonglab.xyz")[portfolio.uylonglab.xyz])
  #contact("GitHub", link("https://github.com/SongUylong")[github.com/SongUylong])
  #contact("LinkedIn", link("https://kh.linkedin.com/in/uylong-song-9683aa2aa")[in/uylong-song])
  #contact("Based in", [Phnom Penh, Cambodia])

  #side-head("Education")
  #edu("Paragon International University", "B.S. Management Information Systems", "2024 – Present", "CGPA 3.5 · full scholarship")
  #edu("CAM-ASEAN", "Chinese Language Program", "2026", "GCP Level 6")
  #edu("The Westline School", "High School Diploma", "2023", "exam 99.5, top 1%")

  #side-head("Skills")
  #set par(leading: 0.9em)
  #skill-label("Frontend") \
  #chips("React", "Next.js", "Nuxt", "TypeScript", "Tailwind")
  #v(6pt)
  #skill-label("Backend & data") \
  #chips("NestJS", "Spring Boot", "Laravel", "PostgreSQL", "MySQL", "Redis")
  #v(6pt)
  #skill-label("AI & DevOps") \
  #chips("Claude Code", "Codex", "RAG", "Docker", "Cloudflare")
  #v(6pt)
  #skill-label("Design") \
  #chips("Figma", "Canva")

  #side-head("Languages")
  #set par(leading: 0.7em)
  #text(8.2pt, fill: white)[*Khmer* #text(fill: side-muted)[· native]] \
  #text(8.2pt, fill: white)[*English* #text(fill: side-muted)[· professional, IELTS 6.0]] \
  #text(8.2pt, fill: white)[*Mandarin* #text(fill: side-muted)[· GCP Level 6]]

  #side-head("Certifications")
  #set par(leading: 0.45em)
  #block(below: 7pt, text(8pt, fill: white)[Complete React, Next.js & TypeScript Projects Course #text(fill: side-muted)[· 2025]])
  #block(below: 0pt, text(8pt, fill: white)[The Complete Full-Stack Web Development Bootcamp])
], [
  #text(30pt, weight: 800, fill: navy, tracking: -0.02em)[Song Uylong]
  #v(-2pt)
  #text(12pt, weight: 600, fill: accent)[Full-Stack Developer]
  #v(8pt)
  #text(9.6pt, fill: ink)[Based in Phnom Penh. I ship web and mobile apps, and handle tech and design for global youth programs.]

  #main-head("Experience")

  #role("Full Stack Developer", "SALATECH PTE LTD · sala.co", "Jan 2026 – Present", "Phnom Penh", logo: "sala", url: "https://sala.co", (
    [Build advisory portals with *Nuxt 3, TypeScript and NestJS* microservices.],
    [Built *AI agent loops* (Claude Code, Codex) that turn issue specs into PRs.],
    [Designed REST APIs, tuned PostgreSQL queries and added JWT/RBAC auth.],
  ))

  #role("Project Management — Tech & Operations", "GYLDC × GSLC", "Jan 2026 – Present", "Singapore · Remote", logo: "gyldc", url: "https://ungyldc.org", (
    [Run tech for the *AIGC for Future Global Challenge* (with ITU, DEC40) and the *SDG Youth Public Policy Innovation Challenge*.],
    [Manage submissions, info sessions and partner workflows across 3 cities.],
    [Maintain *four live sites* and designed *100+ posters, flyers and guidebooks*.],
  ))

  #role("Backend Developer & RAG Engineer Intern", "Paragon International University", "Nov 2025 – Nov 2026", "Phnom Penh", logo: "paragon", url: "https://paragoniu.edu.kh", (
    [Built *RAG* pipelines (Neuron AI) for semantic search in the university ERP.],
    [Designed Laravel REST APIs; tuned MySQL indexing and role-based access.],
  ))

  #role("Marketing Executive", "OSG Youth Alliance", "Jan – Apr 2026", "Remote", logo: "osg", url: "https://www.osgyouthalliance.org/", (
    [Ran marketing for the *InnoGrow Incubator, Cohort 2* (US\$100K seed fund).],
    [Led brand, social content, website updates and campaign analytics.],
  ))

  #role("Webapp & Tech Dev Executive Intern", "Origins Studios", "Aug – Oct 2025", "Phnom Penh", logo: "origins", (
    [Built a workflow platform and client sites with Next.js, Prisma and R2.],
    [Prototyped a Python/Arduino *RC car* with live FPV video and wheel control.],
  ))

  #role("Frontend Developer Intern", "CodeForCambodia", "Nov 2024 – Feb 2025", "Phnom Penh", logo: "cfc", url: "https://codeforcambodia.com", (
    [Built responsive React and Tailwind interfaces and integrated REST APIs.],
    [Improved accessibility and cross-browser support on client sites.],
  ))

  #main-head("Featured projects")
  #grid(columns: (1fr, 1fr), column-gutter: 10pt, row-gutter: 10pt,
    project("Amnan Preahthor", "iOS app · 5K+ downloads",
      [Khmer Dharma audio app. I built the Supabase backend, auth and audio delivery.],
      "Supabase · Cloudflare · iOS", url: "apps.apple.com/kh/app/amnan-preahthor/id6767218899", label: "App Store"),
    project("Opportunity for Cambodia", "Founder",
      [Cambodia's platform for scholarships, internships and fellowships.],
      "Next.js · NestJS · PostgreSQL", url: "opportunityforcambodia.com"),
    project("InnoHub", "Microservices platform",
      [Matches youth with real-world SDG challenges.],
      "Spring Boot · Nacos · MySQL · React", url: "innohub.unsdgleadershipcenter.org"),
    project("Cheang Bak Van Hong", "E-commerce · client",
      [E-commerce platform for a Cambodian jewelry brand, with Telegram order alerts.],
      "Turborepo · Next.js · NestJS · Redis", url: "cbvh.com.kh"),
  )

  #main-head("Awards")
  #set text(8.6pt)
  #grid(columns: (1fr, auto), row-gutter: 6pt,
    [*Top 3 of 60* — UniPreneur Season 3], text(fill: muted)[2025],
    [*AI Technical Coach* — AI in Motion (FirstWave × MPTC)], text(fill: muted)[2026],
    [*Best Presentation & Top 4* — ACIYLS], text(fill: muted)[2024],
    [*National Finalist* — ASEAN Data Science Explorers], text(fill: muted)[2024],
    [*Finalist* — Techno Innovation Challenge], text(fill: muted)[2024],
  )
])
