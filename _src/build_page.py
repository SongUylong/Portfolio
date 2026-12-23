"""Builds ../index.html <main> content from the data below.

Edit the data, then run:  python3 _src/build_page.py
It rewrites <main> and the header + mobile dock; the cartoon SVG, icon sprite
and scripts in index.html are kept as they are.
"""
import json
import os
import html
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"

NAV = [("experience", "EXPERIENCE"), ("skills", "SKILLS"), ("work", "WORK"), ("posters", "DESIGN"),
       ("highlights", "HIGHLIGHTS"), ("education", "EDUCATION"), ("contact", "CONTACT")]

# Tech name -> icon file in assets/tech (None = text-only chip)
TECH = {
    "React": "react", "Next.js": "nextdotjs", "Nuxt.js": "nuxt", "Vue": "vuedotjs",
    "TypeScript": "typescript", "JavaScript": "javascript", "Tailwind CSS": "tailwindcss",
    "Framer Motion": "framer", "GSAP": "greensock", "Redux": "redux", "NestJS": "nestjs",
    "Spring Boot": "springboot", "Laravel": "laravel", "PHP": "php", "Node.js": "nodedotjs",
    "Express": "express", "Supabase": "supabase", "PostgreSQL": "postgresql", "MySQL": "mysql",
    "MariaDB": "mariadb", "Prisma": "prisma", "Hibernate": "hibernate", "Kafka": "apachekafka",
    "RabbitMQ": "rabbitmq", "Docker": "docker", "NGINX": "nginx", "Cloudflare": "cloudflare",
    "GitHub Actions": "githubactions", "Git": "git", "GitHub": "github", "Bitbucket": "bitbucket",
    "Gitea": "gitea", "Linux": "linux", "Figma": "figma", "Claude Code": "claude", "Java": "openjdk", "Fastify": "fastify", "Caddy": "caddy", "Redis": "redis", "Vite": "vite", "Elementor": "elementor", "Pi Agent": "pi", "OpenAI Codex": "openai", "Codex": "openai", "RAG · Neuron AI": "neuron", "Prompt & Context Eng.": "prompt",
    "Anthropic": "anthropic", "Python": "python", "Arduino": "arduino", "WordPress": "wordpress",
    "WooCommerce": "woocommerce", "OpenCV": "opencv", "Vercel": "vercel", "Turborepo": "turborepo",
    "Telegram Bot": "telegram",
}

PROJECTS = [
    dict(img="p-site-odyssey", badge="LIVE · GSLC / GYLDC", icon="globe", title="Odyssey Global Challenge",
         desc="Website for an international innovation competition for ages 13–25, with online rounds and finals in Singapore.",
         tech=["React", "TypeScript", "Vite", "Tailwind CSS"], url="https://odysseysummit.org/", label="ODYSSEYSUMMIT.ORG"),
    dict(img="p-site-gslc2", badge="LIVE · MAINTAINED", icon="globe", title="Global SDGs Leadership Center (GSLC) Website",
         desc="Official website of the UNITAR SDGs Singapore Center. I maintain it and publish new programs and events.",
         tech=["WordPress", "Elementor", "PHP", "MySQL"], url="https://unsdgleadershipcenter.org/", label="UNSDGLEADERSHIPCENTER.ORG"),
    dict(img="p-site-gyldc", badge="LIVE · MAINTAINED", icon="globe", title="Global Youth Leadership Development Council (GYLDC) Website",
         desc="Official GYLDC website, covering programs, the academy and the AIGC for Future challenge. I maintain and update it.",
         tech=["WordPress", "PHP", "MySQL"], url="https://ungyldc.org/", label="UNGYLDC.ORG"),
    dict(img="p-site-innohub", badge="LIVE · PLATFORM", icon="server", title="InnoHub",
         desc="Matches young people with SDG challenges from international organizations. Four Spring Boot microservices with a React front end.",
         tech=["Java", "Spring Boot", "Nacos", "MySQL", "Redis", "React"], url="https://innohub.unsdgleadershipcenter.org/", label="INNOHUB"),
    dict(img="p-cbvh", badge="MONOREPO", icon="layers", title="Cheang Bak Van Hong (CBVH)",
         desc="E-commerce platform for a Cambodian jewelry brand: Next.js storefront, NestJS backend and Telegram order alerts.",
         tech=["Turborepo", "NestJS", "Next.js", "TypeScript", "Redis", "Telegram Bot"], url="https://cbvh.com.kh/", label="LIVE"),
    dict(img="p-amnan-store", badge="LIVE APP · 5K+ DOWNLOADS", icon="phone", title="Amnan Preahthor (អំណានព្រះធម៌)",
         desc="Khmer Dharma audio app with 5,000+ iOS downloads. I built the Supabase backend, auth and Cloudflare audio delivery.",
         tech=["Supabase", "Cloudflare", "iOS App Store"], url="https://apps.apple.com/kh/app/amnan-preahthor/id6767218899", label="APP STORE"),
    dict(img="p-o4c", badge="FEATURED · FOUNDER", icon="rocket", title="Opportunity for Cambodia (O4C)",
         desc="Cambodia’s platform for scholarships, internships and fellowships. I founded it and built it end to end.",
         tech=["Next.js", "TypeScript", "NestJS", "Fastify", "Prisma", "PostgreSQL", "Redis", "Caddy"], url="https://opportunityforcambodia.com/", label="OPPORTUNITYFORCAMBODIA.COM"),
    dict(img="p-agentic-hud", badge="AI & AUTOMATION", icon="bot", title="Agentic Coding Pipelines @ Sala.co",
         desc="Agent pipelines that turn a ticket spec into a tested GitHub pull request, used across SALATECH.",
         tech=["Claude Code", "Pi Agent", "Codex", "TypeScript", "GitHub Actions"], url="https://sala.co", label="SALA.CO"),
    dict(img="p-jubbly-hud", badge="BEST PRESENTATION", icon="cpu", title="Smart Occupancy & IoT Energy (Jubbly)",
         desc="Computer vision and IoT sensors track room occupancy and control lights and air-con. Best Presentation at ACIYLS 2024.",
         tech=["Python", "OpenCV", "IoT", "React"]),
    dict(img="p-rccar-hud", badge="IOT ROBOTICS", icon="cpu", title="Origins RC Car & FPV System",
         desc="Wireless RC car with live first-person video, driven with a gaming steering wheel.",
         tech=["Python", "Arduino", "Next.js", "WebSockets"]),
    dict(img="p-origins", badge="INTERNAL TOOL", icon="server", title="Origins Internal System",
         desc="Workflow platform for Origins Studios: tasks, assignments, feedback and file storage.",
         tech=["Next.js", "TypeScript", "Prisma", "Cloudflare"]),
    dict(img="p-smea", badge="CLIENT SITE", icon="globe", title="Cambodia SME Alliance",
         desc="Platform for Cambodian SMEs with a business directory, member events and shared resources.",
         tech=["Next.js", "TypeScript", "Tailwind CSS"], url="https://www.cambodiasmealliance.com/", label="LIVE"),
    dict(img="p-echt", badge="CLIENT SITE", icon="globe", title="Echtventure",
         desc="Website for an ICF-certified coach in Malaysia.",
         tech=["Next.js", "TypeScript", "Tailwind CSS"], url="https://www.echtventure.com", label="LIVE"),
    dict(img="p-move", badge="WEB EXPERIENCE", icon="sparkles", title="TheMove",
         desc="Racing-game website with GSAP video transitions and an animated bento grid.",
         tech=["React", "TypeScript", "GSAP", "Tailwind CSS"], url="https://the-move-pink.vercel.app", label="LIVE",
         url2="https://github.com/SongUylong/TheMove", label2="CODE"),
]

# Long-form details shown in the click-to-open project panel (from the old Next.js portfolio repo)
DETAILS = {
    "p-site-odyssey": dict(role="Web Developer · GYLDC / GSLC", when="2026 – Present",
        story="Website for an international innovation competition for ages 13–25: four challenge tracks, free online rounds and finals in Singapore. I build and maintain it.",
        points=["Challenge, schools, partners and summit pages", "Registration flow for students and schools", "React, TypeScript, Vite and Tailwind"],
        gallery=[]),
    "p-site-innohub": dict(role="Full-stack Developer · GSLC", when="2026 – Present",
        story="InnoHub matches young people with real-world SDG challenges from international organizations. I build the Spring Boot backend and the React front end.",
        points=["Four Spring Boot microservices: gateway, user, challenge, message", "Nacos for service discovery and config", "MySQL per service with Redis caching"],
        gallery=[]),
    "p-site-gslc2": dict(role="Website Maintainer · GSLC", when="Jan 2026 – Present",
        story="Official website of the Global SDGs Leadership Center (UNITAR SDGs Singapore Center). I maintain it and publish new programs and events.",
        points=["Program and event pages", "Initiative and partner sections", "WordPress and Elementor upkeep"],
        gallery=[]),
    "p-site-gyldc": dict(role="Website Maintainer · GYLDC", when="Jan 2026 – Present",
        story="Official website of the Global Youth Leadership Development Council. I maintain it and publish programs such as the AIGC for Future challenge.",
        points=["Program, academy and media pages", "AIGC for Future challenge pages", "WordPress upkeep and publishing"],
        gallery=[]),
    "p-amnan-store": dict(role="Backend Developer", when="2025 – 2026",
        story="Official Khmer Dharma audio streaming app with 5,000+ iOS downloads. I built the backend: Supabase database and auth, and Cloudflare audio delivery.",
        points=["Supabase schema, auth and access rules", "Cloudflare delivery for long audio", "Live on the iOS App Store"],
        gallery=["g/amnan-slice_1", "g/amnan-slice_2", "g/amnan-slice_4", "g/amnan-slice_5", "g/amnan-slice_6", "g/amnan_preahthor_2"]),
    "p-agentic-hud": dict(role="AI Engineer · SALATECH", when="2026",
        story="Agent workflows at SALATECH that take a coding task from ticket spec to a tested pull request, using Pi Agent, Claude Code and OpenAI Codex.",
        points=["Spec → plan → code → tests → pull request", "Task board: Queue, Implementing, Review, Done", "Runs in CI with GitHub Actions"],
        gallery=["g/agentic_workflow_1", "g/agentic_workflow_2"]),
    "p-o4c": dict(role="Founder & Full-stack Developer", when="Feb 2025 – Feb 2026",
        story="Cambodia’s platform for scholarships, internships, fellowships and competitions. I founded it (formerly CamboConnect) and built it end to end.",
        points=["Next.js front end, NestJS API on Fastify", "Prisma, PostgreSQL and Redis", "Self-hosted with Docker and Caddy"],
        gallery=[]),
    "p-cbvh": dict(role="Full-stack Developer", when="2025",
        story="E-commerce platform for a Cambodian jewelry brand, built as a Turborepo monorepo.",
        points=["Next.js storefront and checkout", "Admin inventory panel", "Telegram alert for every order"],
        gallery=[]),
    "p-jubbly-hud": dict(role="Team Jubbly · Tech lead", when="Aug 2024",
        story="Room occupancy and energy system built for ACIYLS 2024. The team won Best Presentation and placed Top 4.",
        points=["OpenCV people counting", "IoT control of lights and air-con", "React dashboard for live data"],
        gallery=["g/award", "g/aciyls"]),
    "p-rccar-hud": dict(role="Webapp & Tech Dev Intern · Origins Studios", when="Aug – Oct 2025",
        story="Remote-controlled car built at Origins Studios with Python and Arduino, streaming live first-person video.",
        points=["Arduino motor and steering control", "Live FPV video", "Low-latency control over WebSockets"],
        gallery=[]),
    "p-origins": dict(role="Full-stack Developer · Origins Studios", when="Aug – Nov 2024",
        story="Internal workflow system for Origins Studios.",
        points=["Tasks, assignments and progress", "Feedback and to-do lists", "Cloudflare R2 file storage"],
        gallery=[]),
    "p-smea": dict(role="Web Developer", when="2025",
        story="Official platform for the Cambodia SME Alliance.",
        points=["Business directory", "Member events", "Shared resources"],
        gallery=[]),
    "p-echt": dict(role="Web Developer", when="2025",
        story="Coaching website for Keith Tay, an ICF-certified coach in Malaysia.",
        points=["Program pages", "Booking paths", "Responsive Next.js build"],
        gallery=[]),
    "p-move": dict(role="Front-end Developer", when="2025",
        story="Racing-game website with GSAP video transitions and an animated bento grid.",
        points=["GSAP video transitions", "Tilting bento grid", "React, Vite and TypeScript"],
        gallery=[]),
}

# Poster & print design wall: (file in assets/img/w, organisation, title, thumb size)
POSTERS = [
    ("w37", "GSLC", "AIGC for Future Global Challenge — $10,000 Prize", "560x700"),
    ("w44", "GSLC", "Tsinghua Global SDG Case Competition", "560x700"),
    ("w59", "GYLDC", "Model United Nations 2026 — Singapore", "560x1054"),
    ("w36", "GSLC", "SDGs Youth Public Policy Challenge 2026 — Cultural Diversity", "560x700"),
    ("w10", "GSLC", "The Digital Urban Commons — WUF13 Baku", "560x933"),
    ("w43", "OSG", "InnoGrow Incubator Program — Cohort #2", "560x747"),
    ("w58", "GAICA", "GAICA Summary Poster — One Framework, Three Levels", "560x879"),
    ("w12", "GSLC", "Future Digital Leaders Workshop — MWC Shanghai", "560x792"),
    ("w38", "GSLC", "WSIS Forum 2026 Side Event — Geneva", "560x700"),
    ("w82", "OSG", "InnoGrow Cohort #2 — 3 Days Left", "560x747"),
    ("w18", "GYLDC", "Immersion Program Guidebook 2027", "560x792"),
    ("w45", "GSLC", "Expert Live Session — UN Focus on Digital Public Infrastructure", "560x700"),
    ("w72", "GYLDC", "GYLDC Flyer — Bridging the Global Youth Impact Gap", "560x792"),
    ("w05", "GSLC", "Global Digital Economy Lighthouse — Call for Cases", "560x792"),
    ("w39", "GSLC", "WIC Wuzhen Talent Excellence Program", "560x792"),
    ("w83", "OSG", "InnoGrow — Info Sharing Session Speakers", "560x747"),
    ("w49", "GAICA", "GAICA — Global AI Competency Assessment", "560x792"),
    ("w28", "GYLDC", "International Day of Engagement in Science", "560x700"),
    ("w02", "GSLC", "AIGC for Future — Infosharing, 16 May", "560x700"),
    ("w68", "GSLC", "Roll-up Banner — United Nations Programs", "560x1318"),
    ("w84", "OSG", "InnoGrow — Registration Deadline Extended", "560x747"),
    ("w51", "GAICA", "GAICA Level 1 — Understand", "560x792"),
    ("w75", "OSG", "Happy National Day Singapore", "560x700"),
    ("w79", "GSLC", "The Digital Pulse — WUF13 Panel Speakers", "560x315"),
    ("w53", "GAICA", "GAICA Level 2 — Apply", "560x792"),
    ("w86", "OSG", "InnoGrow Partnership Announcement — GYLDC", "560x747"),
    ("w20", "GAICA", "GAICA Level 2 — Student Preparation Guidebook", "560x791"),
    ("w73", "GSLC", "Happy International Youth Day — 12 August", "560x700"),
    ("w55", "GAICA", "GAICA Level 3 — Create", "560x792"),
    ("w87", "OSG", "InnoGrow — Alumni Testimonials", "560x747"),
    ("w69", "GSLC", "Roll-up Banner — Learn, Lead, Leap", "560x1318"),
    ("w76", "OSG", "Earth Day — Small Acts, Multiplied", "560x700"),
    ("w77", "GSLC", "Happy Earth Day — GSLC × UNITAR", "560x700"),
]
POSTER_ORGS = [
    ("GSLC", "Global SDGs Leadership Center (UNITAR SDGs Singapore Center)"),
    ("GYLDC", "Global Youth Leadership Development Council"),
    ("GAICA", "Global AI Competency Assessment"),
    ("OSG", "OSG Youth Alliance"),
]

EXPERIENCE = [
    dict(logo="logo-gyldc", title="Project Management (Tech & Operations)", org="Global Youth Leadership Development Council (GYLDC)",
         url="https://ungyldc.org", when="Jan 2026 – Present", where="Singapore · Remote · Full-time",
         points=["Lead tech operations for global youth programs, including the AIGC for Future Global Challenge with ITU and DEC40.",
                 "Run digital campaigns, info sessions and delegate submissions across Singapore, Beijing and Geneva.",
                 "Maintain four live sites: GSLC, GYLDC, Odyssey Global Challenge and InnoHub."],
         tech=["Project Management", "Web Maintenance", "Social Media"]),
    dict(logo="logo-sala", title="Full Stack Developer", org="SALATECH PTE LTD", url="https://sala.co",
         when="Jan 2026 – Present", where="Phnom Penh",
         points=["Build student advisory web apps with Nuxt 3, TypeScript and NestJS microservices.",
                 "Built AI agent pipelines (Claude Code, Codex, Pi Agent) that turn issue specs into tested pull requests.",
                 "Designed REST APIs, optimized PostgreSQL queries and added JWT/RBAC authentication."],
         tech=["Nuxt.js", "NestJS", "TypeScript", "PostgreSQL", "Claude Code"]),
    dict(logo="logo-paragon", title="Backend Developer & RAG Engineer Intern", org="Paragon International University",
         url="https://paragoniu.edu.kh", when="Nov 2025 – Nov 2026", where="Phnom Penh",
         points=["Built RAG pipelines with Neuron AI for semantic search on the university ERP.",
                 "Developed Laravel REST APIs, migrations and admin workflows on MySQL."],
         tech=["Laravel", "PHP", "MySQL", "RAG"]),
    dict(logo="logo-osg", title="Marketing Executive", org="OSG Youth Alliance", url="https://www.osgyouthalliance.org/",
         when="Jan 2026 – Apr 2026", where="Remote",
         points=["Led marketing for the InnoGrow Incubator, Startathon and leadership programs.",
                 "Managed the content calendar, brand guidelines and campaign analytics."],
         tech=["Branding", "Digital Marketing", "Figma"]),
    dict(logo="logo-origins", title="Webapp & Tech Dev Executive Intern", org="Origins Studios", url=None,
         when="Aug 2025 – Oct 2025", where="Phnom Penh",
         points=["Built an internal workflow platform and client sites with Next.js, Prisma and Cloudflare R2.",
                 "Prototyped a wireless RC car with live FPV video using Python and Arduino."],
         tech=["Next.js", "Python", "Arduino", "Cloudflare", "Prisma"]),
    dict(logo="logo-cfc", title="Frontend Developer Intern", org="CodeForCambodia", url="https://codeforcambodia.com",
         when="Nov 2024 – Feb 2025", where="Phnom Penh",
         points=["Built responsive React and Tailwind interfaces and integrated REST APIs.",
                 "Improved accessibility and cross-browser support."],
         tech=["React", "Tailwind CSS", "JavaScript", "Git"]),
]

SKILLS = [
    ("layers", "Frontend & Modern Web", ["React", "Next.js", "Nuxt.js", "Vue", "TypeScript", "JavaScript", "Tailwind CSS", "Framer Motion", "GSAP", "Redux"]),
    ("server", "Backend & APIs", ["NestJS", "Spring Boot", "Laravel", "PHP", "Node.js", "Express", "Supabase", "WebSockets"]),
    ("database", "Data & Distributed", ["PostgreSQL", "MySQL", "MariaDB", "Prisma", "Hibernate", "Kafka", "RabbitMQ", "Eureka / Nacos"]),
    ("cloud", "DevOps & Cloud", ["Docker", "NGINX", "Cloudflare", "GitHub Actions", "Vercel", "Git", "GitHub", "Bitbucket", "Gitea", "Linux", "Figma"]),
    ("bot", "AI & Agentic Loops", ["Claude Code", "Anthropic", "Pi Agent", "OpenAI Codex", "RAG · Neuron AI", "Prompt & Context Eng."]),
]

# Programs I helped run (poster cards) and personal wins (compact list)
PROGRAMS = [
    dict(img="w/w37-s", full="w/w37", when="2026 · GSLC × GYLDC", title="AIGC for Future Global Challenge",
         role="Tech operations & global outreach",
         desc="A youth creative-AI competition co-hosted with ITU and DEC40, linked to the UN AI for Good Global Summit.",
         stats=[("US$10K", "prize pool"), ("4", "themes"), ("2", "host cities")],
         did=["Ran the info sessions and the submission flow",
              "Four themes, from digital culture to green development",
              "Finals in Beijing and Geneva, July 2026"]),
    dict(img="w/w36-s", full="w/w36", when="2025 – 2026 · GSLC × Renmin University", title="SDG Youth Public Policy Innovation Challenge",
         role="Outreach for two fully funded editions",
         desc="Youth teams pitch public policy ideas for the SDGs. The 2026 edition more than doubled the first one.",
         stats=[("866", "proposals in 2026"), ("4,000+", "participants"), ("~70", "countries")],
         did=["2025: 1,400+ participants from 55 countries, on food security and poverty",
              "2026: 200+ universities, 15 teams in the final, on cultural diversity",
              "Finals at Renmin University in Beijing, then a field study in Suzhou"]),
    dict(img="w/w59-s", full="w/w59", when="Dec 2026 · GYLS × GYLDC", title="Model United Nations 2026, Singapore",
         role="Poster design & outreach",
         desc="A four-day MUN for delegates aged 13–24, with SMU and NCS Singapore, 15–18 Dec 2026.",
         stats=[("400+", "delegates"), ("10+", "committees"), ("4", "days")],
         did=["Designed the main poster and registration materials",
              "Ran outreach to schools and youth groups",
              "Open to delegates aged 13–24"]),
    dict(img="h-innogrow", full="h-innogrow", when="2026 · OSG Youth Alliance", title="InnoGrow Incubator, Cohort 2",
         role="Marketing",
         desc="A six-month incubator taking youth sustainability start-ups from prototype to investment-ready, 16 Mar – 15 Sep 2026.",
         stats=[("US$100K", "seed fund"), ("5", "start-ups"), ("6", "months")],
         did=["Built the content calendar and brand guidelines",
              "Designed the cohort campaign and social posts",
              "Tracked campaign analytics to grow applications"]),
]

AWARDS = [
    dict(img="logo-aim", when="2026", title="AI Technical Coach, AI in Motion",
         desc="Coached start-up founders on MVPs and generative AI. FirstWave × MPTC."),
    dict(img="a-unipreneur", when="2025", title="Top 3 of 60, UniPreneur Season 3",
         desc="With Bac.ai. Khmer Enterprise × Thurawadh."),
    dict(img="a-aciyls", when="2024", title="Best Presentation, ACIYLS 2024",
         desc="Top 4 with team Jubbly’s IoT energy system."),
    dict(img="a-asean", when="2024", title="National Finalist, ASEAN Data Science Explorers",
         desc="Data analytics for sustainable development. ASEAN Foundation × SAP."),
    dict(img="a-techo", when="2024", title="Finalist, Techno Innovation Challenge",
         desc="One place for every youth opportunity in Cambodia."),
    dict(img="a-scholar", when="2024", title="100% scholarship, Paragon IU",
         desc="Four years of tuition for a 99.5 national exam score."),
]

EDUCATION = [
    dict(img="e-paragon", when="2024 – Present", title="Paragon International University",
         sub="B.S. Management Information Systems · Junior",
         points=["100% academic scholarship", "Software architecture, databases, networks and security"]),
    dict(img="e-camasean", when="Jan – Oct 2026", title="CAM-ASEAN", sub="Chinese Language Program",
         points=["Mandarin Chinese, GCP Level 6"]),
    dict(img="e-instinct-logo", when="Jun – Dec 2023", title="Instinct Institute", sub="Certified Web Developer",
         points=["Full-stack web with Express.js and React.js"]),
    dict(img="e-westline", when="2017 – 2023", title="The Westline School", sub="High School Diploma",
         points=["National exam 99.5, Grade A (top 1%)", "TOEFL ITP 532 · IELTS 6.0"]),
]

STATS = [("14", "SHIPPED PROJECTS", "rocket"), ("5K+", "APP DOWNLOADS", "phone"),
         ("6", "ROLES & INTERNSHIPS", "briefcase"), ("TOP 3", "OF 60 STARTUP TEAMS", "trophy"),
         ("99.5", "GRADE A · TOP 1% NATIONAL", "award"), ("100%", "SCHOLARSHIP · PARAGON IU", "grad")]

# One clean band under the hero: what I do, alternating solid / outline (slides with scroll in main.js)
BAND = ["Developer", "Designer", "Organizer", "Song Uylong"]
# The orange tape crossing it: tools from the skills list
TAPE = ["Next.js", "NestJS", "Spring Boot", "TypeScript", "Supabase", "Docker", "Figma", "Claude Code"]


e = html.escape

# (target, prefix, suffix, decimals, label, icon) — numbers count up once when visible
STAT_ROWS = [(14, "", "", 0, "Shipped projects", "rocket"), (5, "", "K+", 0, "App downloads", "phone"),
             (6, "", "", 0, "Roles &amp; internships", "briefcase"), (3, "Top ", "", 0, "Of 60 startup teams", "trophy"),
             (99.5, "", "", 1, "National exam · top 1%", "award"), (100, "", "%", 0, "Scholarship · Paragon IU", "grad")]

SECTIONS = ["experience", "skills", "work", "posters", "highlights", "education", "contact"]
DOCK = [("experience", "briefcase", "Exp"), ("skills", "layers", "Skills"), ("work", "code", "Work"), ("posters", "pen", "Design"),
        ("highlights", "trophy", "Highlights"), ("contact", "mail", "Contact")]


def icon(name, cls="ui-icon"):
    return f'<svg class="{cls}" aria-hidden="true"><use href="#i-{name}"/></svg>'


def chip(name):
    slug = TECH.get(name)
    img = (f'<img src="assets/tech/{slug}.svg" alt="" width="14" height="14" loading="lazy" decoding="async" />'
           if slug else '<span class="chip-dot" aria-hidden="true"></span>')
    return f'<span class="tech-chip">{img}{e(name)}</span>'


def chips(names):
    return '<div class="chip-row">' + "".join(chip(n) for n in names) + "</div>"


def img(src, alt="", sizes="", widths=(), attrs='loading="lazy" decoding="async"'):
    """<picture> with the light AVIFs from build_media.py and the original webp as fallback."""
    x = src.replace("/", "-")
    have = [w for w in widths if (ROOT / f"assets/img/x/{x}-{w}.avif").exists()]
    base = f'<img src="assets/img/{src}.webp" alt="{e(alt)}" {attrs} />'
    if not have:
        return base
    srcset = ", ".join(f"assets/img/x/{x}-{w}.avif {w}w" for w in have)
    return f'<picture><source type="image/avif" srcset="{srcset}" sizes="{sizes}" />{base}</picture>'


def pic(name, alt, cls="thumb", tag=""):
    t = f'<span class="thumb-tag">{tag}</span>' if tag else ""
    return (f'<div class="{cls}">{t}'
            f'{img(name, alt, "(min-width: 900px) 500px, 86vw", (640, 800, 960, 1120))}</div>')


def zoom(name, full, alt, cls, group, org=""):
    return (f'<button type="button" class="zoom-tile {cls}" data-group="{group}" data-full="assets/img/{full}.webp" '
            f'data-title="{e(alt)}" data-org="{e(org)}" aria-label="View image: {e(alt)}">'
            f'{img(name, "", "132px", (280,))}</button>')


def link(url, label):
    return (f'<a href="{url}" target="_blank" rel="noopener noreferrer" class="card-link">'
            f'{e(label)}{icon("ext", "ui-icon ui-icon-sm")}</a>')


def prop(name, cls="head-prop"):
    """Illustrated prop beside a heading on phones (bigger screens float them round the figure)."""
    return (f'<img class="{cls}" src="assets/props/{name}.webp" alt="" aria-hidden="true" loading="lazy" decoding="async" />')


HEAD_PROPS = {"experience": "briefcase", "skills": "gear", "work": "rocket", "posters": "swatches",
              "highlights": "trophy", "education": "books", "contact": "envelope"}


def sec_head(sid, eyebrow, heading, copy, extra=""):
    n = SECTIONS.index(sid) + 1
    return f'''      <div class="rail rail-left reveal">
        <div class="sec-index"><b>{n:02d}</b><i>/{len(SECTIONS):02d}</i><span class="sec-rule"></span></div>
        {prop(HEAD_PROPS[sid])}
        <span class="eyebrow" data-scramble>// {eyebrow}</span>
        <h2 class="section-heading" data-split>{heading}</h2>
        <p class="section-copy">{copy}</p>{extra}
      </div>
'''


def section(sid, left, right, cls="band"):
    return f'''    <section class="section {cls}" id="{sid}">
{left}      <div class="rail rail-right">
{right}      </div>
    </section>

'''


def build_header():
    nav = "\n".join(f'      <a href="#{k}"><i>{SECTIONS.index(k) + 1:02d}</i>{v}</a>' for k, v in NAV)
    dock = "\n".join(f'    <a href="#{k}">{icon(ic)}<span>{lab}</span></a>' for k, ic, lab in DOCK)
    return f'''  <header class="site-header" id="top">
    <a href="#hero" class="brand" aria-label="Song Uylong, back to top">
      <span class="brand-logo"><img src="assets/img/logo-sm.webp" alt="" width="28" height="28" /></span>
    </a>

    <nav class="site-nav" aria-label="Primary">
{nav}
    </nav>

    <button type="button" class="theme-toggle" id="themeToggle" aria-label="Switch to light theme">{icon("sun", "ui-icon i-sun")}{icon("moon", "ui-icon i-moon")}</button>
    <button type="button" class="theme-toggle outfit-toggle" id="outfitToggle" aria-label="Change outfit: put on the Paragon.U jersey" title="Change outfit">{icon("shirt", "ui-icon i-shirt")}{icon("tie", "ui-icon i-tie")}</button>
    <button type="button" class="header-cv" data-detail="cv-view">{icon("ext")}<span>CV</span></button>
  </header>

  <nav class="dock" aria-label="Sections">
{dock}
  </nav>
'''


def build_main():
    out = []
    out.append(f'''    <section class="section hero" id="hero">
      <span class="hud-corner hud-tl" aria-hidden="true"></span>
      <span class="hud-corner hud-br" aria-hidden="true"></span>
      <div class="hero-left">
        <p class="kicker"><span class="status-dot" aria-hidden="true"></span>OPEN TO TECH OPPORTUNITIES</p>
        <h1 class="hero-title" data-split><span class="hw">Song</span> <span class="hw accent">Uylong</span></h1>
        <p class="hero-role">Full-stack developer</p>
        <p class="hero-sub">Based in Phnom Penh. I ship web and mobile apps, and handle tech and design for global youth programs.</p>
        <div class="cta-row">
          <a href="#work" class="cta-pill"><span>See my work</span>{icon("ext", "ui-icon ui-icon-sm")}</a>
          <button type="button" class="cta-ghost" data-detail="cv-view">{icon("ext")}<span>View CV</span></button>
        </div>
        <div class="social-icons">
          <a href="https://github.com/SongUylong" target="_blank" rel="noopener noreferrer" aria-label="GitHub">{icon("github")}</a>
          <a href="https://kh.linkedin.com/in/uylong-song-9683aa2aa" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">{icon("linkedin")}</a>
          <a href="mailto:uylongsong@gmail.com" aria-label="Email">{icon("mail")}</a>
        </div>
      </div>

      <div class="hero-right">
        <div class="panel term">
          <div class="term-bar"><i></i><i></i><i></i><span>uylong@pnh: ~</span></div>
<pre class="term-body"><span class="p">$</span> whoami
song_uylong — full-stack developer
<span class="p">$</span> cat now.txt
<span class="a">›</span> tech &amp; ops @ gyldc
<span class="a">›</span> agent loops @ sala.co
<span class="a">›</span> growing opportunityforcambodia
<span class="p">$</span> status --hire
<span class="ok">● available for new projects</span><span class="caret"></span></pre>
        </div>
        <dl class="panel readout">
          <div><dt>Location</dt><dd>11.56°N 104.93°E</dd></div>
          <div><dt>Local time</dt><dd id="clock">--:--</dd></div>
          <div><dt>Shipped</dt><dd><span data-count>14</span> projects</dd></div>
          <div><dt>Coding since</dt><dd>2023</dd></div>
        </dl>
      </div>
      <a href="#work" class="scroll-cue" aria-label="Scroll to work"><span></span>SCROLL</a>
    </section>

    <section class="section player" id="player" aria-label="Number 24, Paragon.U Table Tennis Club">
      <div class="player-tag reveal">
        <span class="eyebrow" data-scramble>// table tennis</span>
        <h2 class="section-heading" data-split>Number 24</h2>
        <p class="section-copy">Paragon.U Table Tennis Club</p>
      </div>
    </section>

    <div class="ribbons" id="ribbons" aria-hidden="true">
      <div class="ribbon ribbon-b"><div class="ribbon-track">{"".join(f'<span class="tape-word">{e(t)}</span><span class="tape-star"></span>' for t in TAPE * 4)}</div></div>
      <div class="ribbon ribbon-a"><div class="ribbon-track">{"".join(f'<span class="band-word{" is-outline" if i % 2 else ""}">{e(t)}</span><span class="band-dot"></span>' for i, t in enumerate(BAND * 4))}</div></div>
    </div>

''')

    # ---------- experience: timeline ----------
    items = []
    for x in EXPERIENCE:
        org = (f'<a href="{x["url"]}" target="_blank" rel="noopener noreferrer">{e(x["org"])}</a>'
               if x["url"] else e(x["org"]))
        pts = "".join(f"<li>{e(t)}</li>" for t in x["points"])
        now = ' <span class="now-tag">NOW</span>' if "Present" in x["when"] else ""
        items.append(f'''          <article class="panel job-card reveal">
            <span class="tl-node" aria-hidden="true"></span>
            <div class="job-head">
              <span class="org-logo">{img(x["logo"], "", "46px", (128,))}</span>
              <div>
                <h3>{e(x["title"])}{now}</h3>
                <p class="job-org">{org}</p>
              </div>
            </div>
            <div class="job-when"><span>{icon("cal", "ui-icon ui-icon-sm")}{e(x["when"])}</span><span>{icon("pin", "ui-icon ui-icon-sm")}{e(x["where"])}</span></div>
            <ul class="job-points">{pts}</ul>
            {chips(x["tech"])}
          </article>
''')
    out.append(section("experience", sec_head("experience", "professional experience", "Where I<br />work",
        "Six roles across startups, a university and global youth organizations."),
        '        <div class="timeline" id="timeline">\n          <span class="tl-beam" aria-hidden="true"></span><span class="tl-head" aria-hidden="true"></span>\n' + "".join(items) + "        </div>\n"))

    # ---------- skills: icon tile matrix ----------
    def tile(n):
        slug = TECH.get(n)
        mark = (f'<img src="assets/tech/{slug}.svg" alt="" width="24" height="24" loading="lazy" decoding="async" />'
                if slug else f'<b>{e("".join(w[0] for w in n.replace("·", " ").split()[:2]).upper())}</b>')
        return f'<li class="tile">{mark}<span>{e(n)}</span></li>'
    groups = "".join(f'''        <div class="panel skill-card reveal">
          <h3>{icon(ic)}<span>{e(name)}</span><i>{len(list_):02d}</i></h3>
          <ul class="tile-grid">{"".join(tile(n) for n in list_)}</ul>
        </div>
''' for ic, name, list_ in SKILLS)
    out.append(section("skills", sec_head("skills", "technical skills", "Full-stack<br />toolkit",
        "Front end, backend, data, DevOps and AI tooling I use in production."),
        groups))

    # ---------- work: vertical list on desktop, swipe carousel on phones ----------
    cards, details = [], []
    for i, p in enumerate(PROJECTS, 1):
        links = ""
        if p.get("url"):
            links += link(p["url"], p["label"])
        if p.get("url2"):
            links += link(p["url2"], p["label2"])
        d = DETAILS.get(p["img"])
        more = (f'<button type="button" class="more-btn" data-detail="d-{p["img"]}" aria-haspopup="dialog">'
                f'{icon("layers", "ui-icon ui-icon-sm")}Details</button>') if d else ""
        if d:
            shots = [p["img"]] + d["gallery"]
            slides = "".join(f'<img src="assets/img/{g}.webp" alt="{e(p["title"])} — image {k}" decoding="async" />'
                             for k, g in enumerate(shots, 1))
            pts = "".join(f"<li>{e(t)}</li>" for t in d["points"])
            details.append(f'''    <template id="d-{p["img"]}">
      <div class="sheet-gallery" data-count="{len(shots)}">{slides}</div>
      <div class="sheet-body">
        <span class="badge">{icon(p["icon"], "ui-icon ui-icon-sm")}{e(p["badge"])}</span>
        <h3 class="sheet-title">{e(p["title"])}</h3>
        <div class="job-when"><span>{icon("user", "ui-icon ui-icon-sm")}{e(d["role"])}</span><span>{icon("cal", "ui-icon ui-icon-sm")}{e(d["when"])}</span></div>
        <p class="sheet-story">{e(d["story"])}</p>
        <span class="eyebrow">// highlights</span>
        <ul class="job-points">{pts}</ul>
        <span class="eyebrow">// stack</span>
        {chips(p["tech"])}
        {f'<div class="card-links">{links}</div>' if links else ""}
      </div>
    </template>
''')
        cards.append(f'''        <article class="panel project-card{" has-detail" if d else ""}"{f' data-detail="d-{p["img"]}"' if d else ""}>
          {pic(p["img"], p["title"], tag=f"P-{i:02d}")}
          <div class="card-meta">
            <span class="badge">{icon(p["icon"], "ui-icon ui-icon-sm")}{e(p["badge"])}</span>
          </div>
          <h3>{e(p["title"])}</h3>
          <p>{e(p["desc"])}</p>
          {chips(p["tech"])}
          <div class="card-links">{links}{more}</div>
        </article>
''')
    work_head = sec_head("work", "projects &amp; highlights", "Shipped<br />projects",
        "Client sites, platforms and products I have built and shipped.",
        f'\n        <div class="mini-stats"><span>{icon("rocket")}14 projects</span><span>{icon("phone")}5K+ downloads</span><span>{icon("globe")}9 live sites</span></div>')
    out.append(f'''    <section class="section band work" id="work">
      <div class="work-pin">
{work_head}        <div class="rail rail-right">
          <div class="snap-track" id="workTrack">
{"".join(cards)}          </div>
        </div>
        <div class="work-hud" aria-hidden="true">
          <span class="work-count"><b id="workNow">01</b>/{len(PROJECTS):02d}</span>
          <span class="work-bar"><i id="workBar"></i><img id="workRocket" src="assets/props/rocket.webp" alt="" width="44" height="40" loading="lazy" decoding="async" /></span>
          <span class="work-name" id="workName">{e(PROJECTS[0]["title"])}</span>
        </div>
      </div>
    </section>

''')
    # ---------- posters: masonry wall, click opens the lightbox ----------
    tiles = "".join(f'''          <button type="button" class="poster-tile" data-org="{o}" data-full="assets/img/w/{f}.webp" data-title="{e(t)}" aria-label="Open poster: {e(t)}">
            {img(f"w/{f}-s", t, "(min-width: 900px) 150px, (min-width: 640px) 30vw, 46vw", (280, 560), f'width="{wh.split("x")[0]}" height="{wh.split("x")[1]}" loading="lazy" decoding="async"')}
            <span class="poster-cap"><b>{e(o)}</b>{e(t)}</span>
          </button>
''' for f, o, t, wh in POSTERS)
    out.append(section("posters", sec_head("posters", "design work", "Posters<br />&amp; print",
        "Posters, flyers and guidebooks for GSLC, GYLDC, GAICA and OSG Youth Alliance. A selection is below.",
        f'\n        <div class="mini-stats"><span>{icon("pen")}100+ designs</span><span>{icon("cal")}10+ events</span><span>{icon("globe")}{len(POSTER_ORGS)} organisations</span></div>'),
        f'        <div class="poster-wall" id="posterWall">\n{tiles}        </div>\n'))

    # clickable areas over the CV preview, measured from the PDF's own links (see _src/cv/build_cv.sh)
    EXT = ' target="_blank" rel="noopener noreferrer"'
    cv_links = json.load(open(os.path.join(os.path.dirname(__file__), "cv", "links.json")))
    cv_hot = "".join(
        f'<a class="cv-hot" href="{e(l["u"])}"{"" if l["u"].startswith("mailto:") else EXT} '
        f'style="left:{l["x"]}%;top:{l["y"]}%;width:{l["w"]}%;height:{l["h"]}%" aria-label="{e(l["u"])}"></a>'
        for l in cv_links)
    details.append(f'''    <template id="cv-view">
      <div class="cv-view">
        <div class="cv-bar">
          <h3 class="sheet-title">Song Uylong &middot; CV</h3>
          <a href="assets/Song_Uylong_CV.pdf" class="cta-pill cv-btn" download>{icon("download")}<span>Download PDF</span></a>
          <a href="assets/Song_Uylong_CV.pdf" class="cta-ghost cv-btn" target="_blank" rel="noopener">{icon("ext")}<span>Open</span></a>
        </div>
        <div class="cv-page"><div class="cv-sheet"><img src="assets/img/cv-preview.webp" width="1241" height="1754" alt="Song Uylong CV, page 1" decoding="async" />{cv_hot}</div></div>
      </div>
    </template>
''')
    out.append("".join(details) + '''    <div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle" hidden>
      <div class="sheet-backdrop" data-close></div>
      <div class="sheet-panel panel">
        <button type="button" class="sheet-close" data-close aria-label="Close details">&times;</button>
        <div class="sheet-content" id="sheetContent"></div>
      </div>
    </div>

''')

    # ---------- highlights: program cards + wins list ----------
    progs = "".join(f'''        <article class="panel prog-card reveal">
          {zoom(p["img"], p["full"], p["title"], "prog-pic", "programs", p["when"])}
          <div class="prog-head">
            <span class="award-when">{icon("cal", "ui-icon ui-icon-sm")}{e(p["when"])}</span>
            <h3>{e(p["title"])}</h3>
            <p class="prog-role">{e(p["role"])}</p>
          </div>
          <div class="prog-body">
            <p class="prog-desc">{e(p["desc"])}</p>
            <div class="prog-stats">{"".join(f'<div><b data-count>{e(n)}</b><span>{e(l)}</span></div>' for n, l in p["stats"])}</div>
            <ul class="prog-did">{"".join(f"<li>{e(d)}</li>" for d in p["did"])}</ul>
          </div>
        </article>
''' for p in PROGRAMS)
    wins = "".join(f'''          <li class="win">
            {zoom(a["img"], a["img"], a["title"], "win-pic", "wins", a["when"])}
            <div><h3>{e(a["title"])}</h3><p>{e(a["desc"])}</p></div>
            <span class="win-year">{e(a["when"])}</span>
          </li>
''' for a in AWARDS)
    out.append(section("highlights", sec_head("highlights", "highlights &amp; impact", "Highlights",
        "Youth programs I helped run, and awards."),
        '        <div class="prog-list" id="progList">\n' + progs + "        </div>\n"
        '        <div class="panel wins reveal">\n          <p class="wins-head">' + icon("trophy", "ui-icon ui-icon-sm") + 'Wins &amp; recognition</p>\n'
        '          <ul>\n' + wins + "          </ul>\n        </div>\n"))

    # ---------- education ----------
    ed = "".join(f'''        <article class="panel edu-card reveal">
          {pic(x["img"], x["title"])}
          <span class="award-when">{icon("cal", "ui-icon ui-icon-sm")}{e(x["when"])}</span>
          <h3>{e(x["title"])}</h3>
          <p class="edu-sub">{e(x["sub"])}</p>
          <ul class="job-points">{"".join(f"<li>{e(t)}</li>" for t in x["points"])}</ul>
        </article>
''' for x in EDUCATION)
    out.append(section("education", sec_head("education", "education &amp; credentials", "Academic<br />journey",
        "Management Information Systems on a full scholarship, and Mandarin to GCP Level 6."),
        ed))

    # ---------- contact ----------
    rows = [("mail", "Email", "mailto:uylongsong@gmail.com", "uylongsong@gmail.com"),
            ("github", "GitHub", "https://github.com/SongUylong", "github.com/SongUylong"),
            ("linkedin", "LinkedIn", "https://kh.linkedin.com/in/uylong-song-9683aa2aa", "in/uylong-song"),
            ("globe", "Portfolio", "https://portfolio.uylonglab.xyz/", "portfolio.uylonglab.xyz"),
            ("download", "CV", "assets/Song_Uylong_CV.pdf", "Song_Uylong_CV.pdf")]
    crow = "".join(f'''          <a class="contact-row" href="{href}"{' target="_blank" rel="noopener noreferrer"' if href.startswith("http") else (" download" if href.endswith(".pdf") else "")}>
            <span class="contact-icon">{icon(ic)}</span>
            <span class="contact-text"><span class="contact-label">{lab}</span><span class="contact-value">{e(txt)}</span></span>
            {icon("ext", "ui-icon ui-icon-sm contact-go")}
          </a>
''' for ic, lab, href, txt in rows)
    left = f'''      <div class="rail rail-left reveal">
        <div class="sec-index"><b>{len(SECTIONS):02d}</b><i>/{len(SECTIONS):02d}</i><span class="sec-rule"></span></div>
        {prop(HEAD_PROPS["contact"])}
        <p class="kicker"><span class="status-dot" aria-hidden="true"></span>OPEN TO WORK</p>
        <h2 class="section-heading" data-split>Let&rsquo;s<br />connect</h2>
        <p class="section-copy">Open to full-stack and AI roles. Email is the fastest way to reach me.</p>
        <a href="mailto:uylongsong@gmail.com" class="big-mail">uylongsong<wbr />@gmail.com</a>
      </div>
'''
    out.append(section("contact", left, f'''        <div class="panel contact-card reveal">
{crow}          <div class="contact-row static">
            <span class="contact-icon">{icon("pin")}</span>
            <span class="contact-text"><span class="contact-label">Location</span><span class="contact-value">Phnom Penh, Cambodia · UTC+7</span></span>
          </div>
        </div>
''', "band band-contact"))

    ext_attr = ' target="_blank" rel="noopener noreferrer"'
    socials = "".join(f'<a href="{h}"{ext_attr if h.startswith("http") else ""} aria-label="{l}">{icon(i)}</a>'
                      for i, l, h in [("github", "GitHub", "https://github.com/SongUylong"),
                                      ("linkedin", "LinkedIn", "https://kh.linkedin.com/in/uylong-song-9683aa2aa"),
                                      ("mail", "Email", "mailto:uylongsong@gmail.com")])
    out.append(f'''    <footer class="site-footer">
      <div class="footer-card">
        <div class="footer-brand">
          <img src="assets/img/logo-sm.webp" alt="" width="40" height="40" loading="lazy" />
          <div>
            <p class="footer-name">Song Uylong</p>
            <p class="footer-role">Full-stack developer</p>
          </div>
        </div>
        <div class="footer-social">{socials}<a class="footer-top" href="#top" aria-label="Back to top">Top <span aria-hidden="true">&uarr;</span></a></div>
      </div>
      <p class="footer-meta"><span>&copy; 2026 Song Uylong</span><span class="footer-sep">/</span><span>Built in Phnom Penh, Cambodia</span><span class="footer-sep">/</span><button type="button" class="motion-toggle" id="motionToggle" role="switch" aria-checked="true">Motion <b>on</b></button></p>
    </footer>
''')
    return "".join(out)


def main():
    s = INDEX.read_text()
    s = re.sub(r'(<main class="page-content">\n).*?(\s*</main>)',
               lambda m: m.group(1) + build_main() + m.group(2), s, flags=re.S)
    # header + mobile dock (replaces any earlier header / drawer / dock)
    s = re.sub(r'  <header class="site-header".*?(?=  <main class="page-content">)',
               lambda m: build_header() + "\n", s, flags=re.S)
    INDEX.write_text(s)
    print("built", INDEX)


if __name__ == "__main__":
    main()
