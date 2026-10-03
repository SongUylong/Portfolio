// src/components/projects-section.tsx
"use client"; // Mark as Client Component for Framer Motion

import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Github,
  ExternalLink,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"; // Lucide React icons
import AppLayout from "@/components/layout/AppLayout";
import Image from "next/image";
// Technology Icons
import {
  SiNextdotjs,
  SiTypescript,
  SiTailwindcss,
  SiReact,
  SiJavascript,
  SiHtml5,
  SiCss,
  SiPostgresql,
  SiMongodb,
  SiExpress,
  SiNodedotjs,
  SiSocketdotio,
  SiMui,
  SiSpotify,
  SiYoutube,
  SiFfmpeg,
  SiVite,
  SiEslint,
  SiPrisma,
  SiGreensock,
  SiCloudflare,
  SiSupabase,
  SiApple,
} from "react-icons/si";
import { TbApi, TbCloudRain, TbBrush, TbPaint } from "react-icons/tb";
import { MdSecurity } from "react-icons/md";

export default function ProjectsSection() {
  const [fullscreenImage, setFullscreenImage] = useState<{
    images: string[];
    currentIndex: number;
  } | null>(null);

  // Disable scroll when fullscreen is open
  useEffect(() => {
    if (fullscreenImage) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }

    return () => {
      document.body.style.overflow = "unset";
    };
  }, [fullscreenImage]);

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (!fullscreenImage) return;

      if (e.key === "Escape") {
        setFullscreenImage(null);
      } else if (e.key === "ArrowLeft") {
        handlePrevImage();
      } else if (e.key === "ArrowRight") {
        handleNextImage();
      }
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [fullscreenImage]);

  const handlePrevImage = () => {
    setFullscreenImage((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        currentIndex:
          prev.currentIndex === 0
            ? prev.images.length - 1
            : prev.currentIndex - 1,
      };
    });
  };

  const handleNextImage = () => {
    setFullscreenImage((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        currentIndex: (prev.currentIndex + 1) % prev.images.length,
      };
    });
  };

  const openFullscreen = (images: string[], startIndex: number = 0) => {
    setFullscreenImage({ images, currentIndex: startIndex });
  };

  // Function to get technology icon
  const getTechIcon = (tech: string) => {
    const iconMap: { [key: string]: React.ReactNode } = {
      "Next.js 14": (
        <SiNextdotjs className="w-3 h-3 text-neutral-900 dark:text-neutral-100" />
      ),
      "Next.js": (
        <SiNextdotjs className="w-3 h-3 text-neutral-900 dark:text-neutral-100" />
      ),
      React: <SiReact className="w-3 h-3 text-blue-500 dark:text-blue-400" />,
      "React 18": (
        <SiReact className="w-3 h-3 text-blue-500 dark:text-blue-400" />
      ),
      "React 19": (
        <SiReact className="w-3 h-3 text-blue-500 dark:text-blue-400" />
      ),
      TypeScript: (
        <SiTypescript className="w-3 h-3 text-blue-600 dark:text-blue-400" />
      ),
      TailwindCSS: (
        <SiTailwindcss className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
      ),
      "Tailwind CSS": (
        <SiTailwindcss className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
      ),
      JavaScript: (
        <SiJavascript className="w-3 h-3 text-yellow-600 dark:text-yellow-400" />
      ),
      HTML: (
        <SiHtml5 className="w-3 h-3 text-orange-600 dark:text-orange-400" />
      ),
      CSS: <SiCss className="w-3 h-3 text-blue-600 dark:text-blue-400" />,
      "Prisma ORM": (
        <SiPrisma className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
      ),
      PostgreSQL: (
        <SiPostgresql className="w-3 h-3 text-blue-700 dark:text-blue-400" />
      ),
      "NextAuth.js": (
        <MdSecurity className="w-3 h-3 text-green-600 dark:text-green-400" />
      ),
      Recharts: (
        <TbApi className="w-3 h-3 text-purple-600 dark:text-purple-400" />
      ),
      MongoDB: (
        <SiMongodb className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      ),
      "Express.js": (
        <SiExpress className="w-3 h-3 text-neutral-700 dark:text-neutral-300" />
      ),
      "Node.js": (
        <SiNodedotjs className="w-3 h-3 text-green-600 dark:text-green-400" />
      ),
      "Socket.io": (
        <SiSocketdotio className="w-3 h-3 text-neutral-800 dark:text-neutral-200" />
      ),
      JWT: <MdSecurity className="w-3 h-3 text-rose-600 dark:text-rose-400" />,
      "Weather API": (
        <TbCloudRain className="w-3 h-3 text-sky-500 dark:text-sky-400" />
      ),
      "Material-UI": (
        <SiMui className="w-3 h-3 text-blue-600 dark:text-blue-400" />
      ),
      "Spotify API": (
        <SiSpotify className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      ),
      "YouTube API": (
        <SiYoutube className="w-3 h-3 text-red-600 dark:text-red-400" />
      ),
      FFmpeg: (
        <SiFfmpeg className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      ),
      GSAP: (
        <SiGreensock className="w-3 h-3 text-green-600 dark:text-green-400" />
      ),
      Vite: (
        <SiVite className="w-3 h-3 text-purple-600 dark:text-purple-400" />
      ),
      ESLint: (
        <SiEslint className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
      ),
      "Cloudflare R2": (
        <SiCloudflare className="w-3 h-3 text-amber-600 dark:text-amber-400" />
      ),
      Cloudflare: (
        <SiCloudflare className="w-3 h-3 text-amber-600 dark:text-amber-400" />
      ),
      Supabase: (
        <SiSupabase className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      ),
      "iOS / App Store": (
        <SiApple className="w-3 h-3 text-neutral-900 dark:text-neutral-100" />
      ),
      "Backend Architecture": (
        <TbApi className="w-3 h-3 text-blue-600 dark:text-blue-400" />
      ),
      "Scale & High Availability": (
        <TbApi className="w-3 h-3 text-purple-600 dark:text-purple-400" />
      ),
      Prisma: (
        <SiPrisma className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
      ),
      "Adobe Photoshop": (
        <TbPaint className="w-3 h-3 text-[#001E36] dark:text-[#31A8FF]" />
      ),
      "Adobe Illustrator": (
        <TbBrush className="w-3 h-3 text-[#330000] dark:text-[#FF9A00]" />
      ),
      "AI & LLMs": (
        <TbApi className="w-3 h-3 text-amber-600 dark:text-amber-400" />
      ),
      Python: (
        <TbApi className="w-3 h-3 text-yellow-600 dark:text-yellow-400" />
      ),
      OpenCV: (
        <TbApi className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
      ),
      Arduino: (
        <TbApi className="w-3 h-3 text-teal-600 dark:text-teal-400" />
      ),
      IoT: <TbApi className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />,
    };

    return (
      iconMap[tech] || (
        <TbApi className="w-3 h-3 text-neutral-500 dark:text-neutral-400" />
      )
    );
  };

  // Image Carousel Component
  const ImageCarousel = ({ images }: { images: string[] }) => {
    const [currentIndex, setCurrentIndex] = useState(0);

    useEffect(() => {
      const interval = setInterval(() => {
        setCurrentIndex((prevIndex) => (prevIndex + 1) % images.length);
      }, 3000);

      return () => clearInterval(interval);
    }, [images.length]);

    return (
      <div
        className="relative w-full h-56 sm:h-60 overflow-hidden cursor-pointer group/image bg-slate-100 dark:bg-slate-900/60"
        onClick={() => openFullscreen(images, currentIndex)}
      >
        {images.map((img, idx) => (
          <Image
            key={idx}
            src={img}
            alt={`Slide ${idx + 1}`}
            width={600}
            height={400}
            className={`absolute top-0 left-0 w-full h-full object-cover object-top transition-all duration-700 ${
              idx === currentIndex
                ? "opacity-100 scale-100 group-hover/image:scale-105"
                : "opacity-0 scale-95 pointer-events-none"
            }`}
            onError={(e) => {
              e.currentTarget.src =
                "https://placehold.co/600x400/E0E0E0/333333?text=Image+Error";
            }}
          />
        ))}

        {/* Carousel slide indicators */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10 px-2 py-1 rounded-full bg-black/50 backdrop-blur-xs">
          {images.map((_, dotIdx) => (
            <span
              key={dotIdx}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                dotIdx === currentIndex ? "w-4 bg-white" : "w-1.5 bg-white/50"
              }`}
            />
          ))}
        </div>

        {/* Click to expand overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover/image:bg-black/35 transition-colors duration-300 flex items-center justify-center">
          <span className="text-white opacity-0 group-hover/image:opacity-100 transition-opacity duration-300 text-xs font-semibold px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-xs flex items-center gap-1.5 shadow-sm">
            <ExternalLink className="w-3.5 h-3.5" /> Click to expand
          </span>
        </div>
      </div>
    );
  };

  const projects = [
    {
      name: "Amnan Preahthor (អំណានព្រះធម៌)",
      badge: "LIVE APP • 5K+ DOWNLOADS",
      description:
        "Official Khmer Dharma audio streaming mobile application (ស្ដាប់ព្រះធម៌ដោយគ្មានការរំខាន) initiated and organized by Samdech Preah Oddom Vongsa Kou Sopheap, generously sponsored by Lok Vann Hong and Lok Srey Imphan Vanndy. Served as Backend Developer architecting high-performance Supabase database, authentication, and Cloudflare infrastructure to reliably serve audio streams and scale to 5,000+ active downloads across iOS.",
      technologies: [
        "Backend Architecture",
        "Supabase",
        "Cloudflare",
        "Scale & High Availability",
        "iOS / App Store",
      ],
      imageUrl: "/amnan_preahthor_1.jpg",
      images: [
        "/amnan_preahthor_1.jpg",
        "/amnan_preahthor_2.jpg",
        "/amnan_preahthor_3.jpg",
      ],
      liveUrl: "https://apps.apple.com/kh/app/amnan-preahthor/id6767218899",
    },
    {
      name: "Bac.ai",
      badge: "TOP 3 WINNER",
      description:
        "Cambodia's first Khmer-language AI math assistant for Grade 10–12 students aligned with the official MOEYS curriculum. Uses AI to break down complex mathematical formulas into intuitive, step-by-step Khmer explanations. Awarded Top 3 out of 60 teams at the Khmer Enterprise UniPreneur Program Season 3.",
      technologies: [
        "Next.js",
        "TypeScript",
        "AI & LLMs",
        "Tailwind CSS",
        "PostgreSQL",
        "REST APIs",
      ],
      imageUrl: "/top3.jpeg",
      liveUrl:
        "https://www.paragoniu.edu.kh/paragon-international-university-students-secure-top-3-spot-at-unipreneur-program-season-3-with-ai-powered-education-solution/",
    },
    {
      name: "Agentic Engineering & Workflow (Sala.co)",
      badge: "AI & AUTOMATION",
      description:
        "Researched, architected, and built autonomous agentic workflows at SALATECH (sala.co) to revolutionize software development velocity across the company. Engineered end-to-end automated pipelines combining Pi agent (pi.dev), Claude Code, and OpenAI Codex to autonomously execute coding tasks from ticket specification directly to tested pull request (PR).",
      technologies: [
        "Agentic AI",
        "Pi Agent",
        "Claude Code",
        "Codex",
        "TypeScript",
        "CI/CD Automation",
      ],
      imageUrl: "/agentic_workflow_1.jpg",
      images: ["/agentic_workflow_1.jpg", "/agentic_workflow_2.jpg"],
      liveUrl: "https://sala.co",
    },
    {
      name: "CamboConnect",
      badge: "FEATURED",
      description:
        "A comprehensive platform for finding and participating in opportunities across Cambodia, from startups and hackathons to incubation programs, competitions, and internships. Features user authentication, opportunity management, community engagement, messaging system, real-time notifications, and admin analytics dashboard.",
      technologies: [
        "Next.js 14",
        "React",
        "TypeScript",
        "TailwindCSS",
        "Prisma ORM",
        "PostgreSQL",
        "NextAuth.js",
        "Recharts",
      ],
      imageUrl: "/cambo2.png",
      liveUrl: "https://camboconnect.vercel.app",
    },
    {
      name: "Smart Occupancy & IoT Energy System (Jubbly)",
      badge: "BEST PRESENTATION",
      description:
        "An intelligent room occupancy and electricity optimization system developed for the ASEAN-China-India Youth Leadership Summit (ACIYLS 2024). Utilizes computer vision and IoT sensors to monitor room capacity in real time and automatically modulate lighting and climate control. Awarded Best Presentation Skills and Top 4 overall.",
      technologies: ["Python", "OpenCV", "IoT", "React", "Tailwind CSS"],
      imageUrl: "/award.jpg",
      images: ["/award.jpg", "/aciyls.jpg"],
      liveUrl: "",
    },
    {
      name: "Origins RC Car & FPV System",
      badge: "IOT ROBOTICS",
      description:
        "Engineered a fully remote-controlled RC vehicle powered by Python and Arduino for Origins Studios. Integrated real-time First-Person-View (FPV) video streaming and wireless telemetry control mapped to a physical gaming steering wheel controller.",
      technologies: ["Python", "Arduino", "IoT", "Next.js", "WebSockets"],
      imageUrl: "/origins_rc_car.jpg",
      liveUrl: "",
    },
    {
      name: "Cheang Bak Van Hong",
      badge: "FEATURED",
      description:
        "A luxury and modern semi-e-commerce platform for a prestigious jewelry shop in Cambodia. Architected as a Turborepo monorepo with Next.js frontend and NestJS backend. Features elegant product showcases, administrative inventory control panel, responsive checkout flows, and integrated Telegram checkout notifications for seamless order processing.",
      technologies: [
        "Monorepo",
        "NestJS",
        "Next.js",
        "TypeScript",
        "Tailwind CSS",
        "REST APIs",
      ],
      imageUrl: "/cbvh_screenshot.png",
      liveUrl: "https://cbvh.com.kh/",
    },
    {
      name: "Origins Internal System",
      description:
        "A comprehensive internal management system built for Origins Studios to streamline team workflows. Completed from August to November 2024. Features task management, staff assignments, feedback tracking, todo lists, and progress updates. Integrated with Cloudflare R2 for secure file storage and asset management.",
      technologies: [
        "Next.js",
        "React",
        "TypeScript",
        "Prisma",
        "Cloudflare R2",
        "TailwindCSS",
      ],
      imageUrl: "/originsSytem.png",
      liveUrl: "",
    },
    {
      name: "Cambodia SME Alliance",
      description:
        "Official platform for Cambodia SME Alliance connecting small and medium enterprises across Cambodia. Features business directories, networking initiatives, member event showcases, resource sharing, and modern responsive digital experience tailored for business leaders and entrepreneurs.",
      technologies: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
      imageUrl: "/cambodiasmealliance.png",
      liveUrl: "https://www.cambodiasmealliance.com/",
    },
    {
      name: "Echtventure",
      description:
        "A professional coaching website for Keith Tay, an ICF Certified Professional Coach & HRD Corp Accredited Trainer based in Malaysia. Over 2,500 individuals impacted through coaching, workshops, and leadership programs. Features people-centered programs and transformative coaching services.",
      technologies: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
      imageUrl: "/ecthventure.png",
      liveUrl: "https://www.echtventure.com",
    },

    {
      name: "Poster Design Collection",
      description:
        "A collection of professional posters and graphics created using Adobe Photoshop and Illustrator. Designed for various projects including events, marketing campaigns, and social media content. Features creative compositions, color grading, and visual storytelling.",
      technologies: ["Adobe Photoshop", "Adobe Illustrator"],
      imageUrl: "/poster/thumbnail.avif",
      images: [
        "/poster/481827823_122098939118790284_6376039529041113714_n.jpg",
        "/poster/495576178_122124023438790284_7210057441666196237_n.jpg",
        "/poster/514743688_122134315286790284_2338813963048858815_n.jpg",
        "/poster/520569159_122137517108790284_8427795646377014543_n.jpg",
      ],
      liveUrl: "",
    },
    {
      name: "TheMove",
      description:
        "An interactive racing game website featuring smooth animations, video transitions, and modern UI design. Includes dynamic video transitions with GSAP, interactive bento grid layout with tilt effects, and responsive design with mobile optimization.",
      technologies: [
        "React 19",
        "TypeScript",
        "GSAP",
        "Tailwind CSS",
        "Vite",
        "ESLint",
      ],
      imageUrl: "/move.png",
      liveUrl: "https://the-move-pink.vercel.app",
      githubUrl: "https://github.com/SongUylong/TheMove",
    },
  ];

  // Framer Motion variants for staggered animation of project cards
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15, // Delay between each child animation
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5 },
    },
  };

  // Check if device is mobile
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);

    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  return (
    <AppLayout>
      <section id="projects" className="py-8 sm:py-16 w-full overflow-x-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8 sm:mb-12">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-neutral-50 mb-3">
              Projects
            </h2>
            <p className="text-base sm:text-lg text-neutral-600 dark:text-neutral-300 max-w-2xl mx-auto">
              Showcase of software engineering, agentic AI pipelines, mobile backends, and IoT systems.
            </p>
          </div>
          <motion.div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 items-stretch"
            variants={isMobile ? undefined : containerVariants}
            initial={isMobile ? { opacity: 1 } : "hidden"}
            whileInView={isMobile ? undefined : "visible"}
            animate={isMobile ? { opacity: 1 } : undefined}
            viewport={{ once: true, amount: isMobile ? 0 : 0.2 }}
          >
            {projects.map((project, index) => (
              <motion.div
                key={index}
                variants={isMobile ? undefined : itemVariants}
                initial={isMobile ? { opacity: 1, y: 0 } : undefined}
                animate={isMobile ? { opacity: 1, y: 0 } : undefined}
                className="w-full h-full flex"
              >
                <Card
                  className={`group rounded-2xl border border-slate-200/90 dark:border-slate-700/70 shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 h-full w-full flex flex-col relative overflow-hidden bg-white/95 dark:bg-[#1E3E62]/95 backdrop-blur-xs ${
                    project.name === "Bac.ai"
                      ? "border-emerald-500/60 dark:border-emerald-500/70 bg-gradient-to-b from-emerald-50/40 via-white to-white dark:from-emerald-950/30 dark:via-[#1E3E62] dark:to-[#1E3E62]"
                      : project.name === "CamboConnect"
                        ? "border-amber-500/60 dark:border-amber-500/70 bg-gradient-to-b from-amber-50/40 via-white to-white dark:from-amber-950/30 dark:via-[#1E3E62] dark:to-[#1E3E62]"
                        : ""
                  }`}
                >
                  {/* Featured Badge */}
                  {project.badge && (
                    <div className="absolute top-3 right-3 z-10 pointer-events-none">
                      <div
                        className={`px-3 py-1 rounded-full text-xs font-bold shadow-md flex items-center gap-1.5 ${
                          project.badge.includes("WINNER")
                            ? "bg-gradient-to-r from-emerald-700 to-teal-800 text-white border border-emerald-500/40"
                            : project.badge.includes("FEATURED")
                              ? "bg-gradient-to-r from-amber-400 to-yellow-500 text-neutral-950 border border-amber-300/60"
                              : "bg-gradient-to-r from-indigo-600 to-blue-700 text-white border border-indigo-400/40"
                        }`}
                      >
                        <svg
                          className="w-3 h-3 shrink-0"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                            clipRule="evenodd"
                          />
                        </svg>
                        <span>{project.badge}</span>
                      </div>
                    </div>
                  )}

                  {project.images && project.images.length > 0 ? (
                    <ImageCarousel images={project.images} />
                  ) : (
                    <div
                      className="relative w-full h-56 sm:h-60 overflow-hidden cursor-pointer group/image bg-slate-100 dark:bg-slate-900/60"
                      onClick={() => openFullscreen([project.imageUrl], 0)}
                    >
                      <Image
                        src={project.imageUrl}
                        alt={project.name}
                        width={600}
                        height={400}
                        className="w-full h-full object-cover object-top transition-transform duration-500 group-hover/image:scale-105"
                        onError={(e) => {
                          e.currentTarget.src =
                            "https://placehold.co/600x400/E0E0E0/333333?text=Image+Error";
                        }}
                      />
                      {/* Click to expand overlay */}
                      <div className="absolute inset-0 bg-black/0 group-hover/image:bg-black/35 transition-colors duration-300 flex items-center justify-center">
                        <span className="text-white opacity-0 group-hover/image:opacity-100 transition-opacity duration-300 text-xs font-semibold px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-xs flex items-center gap-1.5 shadow-sm">
                          <ExternalLink className="w-3.5 h-3.5" /> Click to expand
                        </span>
                      </div>
                    </div>
                  )}

                  <CardHeader className="p-5 pb-3">
                    <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50 group-hover:text-primary transition-colors">
                      {project.name}
                    </CardTitle>
                    <CardDescription className="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300 line-clamp-4 mt-2">
                      {project.description}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 flex-1 flex flex-col justify-end">
                    <div className="flex flex-wrap gap-1.5 mt-auto">
                      {project.technologies.map((tech, techIndex) => (
                        <Badge
                          key={techIndex}
                          variant="secondary"
                          className="flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium rounded-md bg-slate-100 text-slate-800 border border-slate-200/90 hover:bg-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700/80 dark:hover:bg-slate-700/80 transition-colors"
                        >
                          {getTechIcon(tech)}
                          <span>{tech}</span>
                        </Badge>
                      ))}
                    </div>
                  </CardContent>

                  <CardFooter className="p-5 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex justify-end gap-2.5 mt-auto">
                    {project.liveUrl && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-700/60 dark:bg-slate-800/50 shadow-xs font-medium transition-colors"
                        asChild
                      >
                        <a
                          href={project.liveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View live demo of ${project.name}`}
                        >
                          <ExternalLink className="h-4 w-4 mr-1.5" /> Live
                        </a>
                      </Button>
                    )}
                    {project.githubUrl && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-slate-300 text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-700/60 dark:bg-slate-800/50 shadow-xs font-medium transition-colors"
                        asChild
                      >
                        <a
                          href={project.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`View GitHub repository for ${project.name}`}
                        >
                          <Github className="h-4 w-4 mr-1.5" /> GitHub
                        </a>
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* Fullscreen Image Modal */}
        {fullscreenImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Image preview"
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setFullscreenImage(null)}
          >
            <div className="relative w-full h-full flex items-center justify-center">
              {/* Close Button */}
              <button
                onClick={() => setFullscreenImage(null)}
                className="absolute top-4 right-4 z-50 p-2.5 bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700/60 rounded-full transition-colors text-white focus:outline-none focus:ring-2 focus:ring-primary"
                aria-label="Close image preview"
              >
                <X className="w-5 h-5 text-white" />
              </button>

              {/* Previous Button */}
              {fullscreenImage.images.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePrevImage();
                  }}
                  className="absolute left-4 z-50 p-3 bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700/60 rounded-full transition-colors text-white focus:outline-none focus:ring-2 focus:ring-primary"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-6 h-6 text-white" />
                </button>
              )}

              {/* Image Container */}
              <div
                className="relative max-w-6xl max-h-[85vh] flex items-center justify-center"
                onClick={(e) => e.stopPropagation()}
              >
                <Image
                  src={fullscreenImage.images[fullscreenImage.currentIndex]}
                  alt={`Fullscreen image ${fullscreenImage.currentIndex + 1}`}
                  width={1920}
                  height={1080}
                  className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl"
                  onError={(e) => {
                    e.currentTarget.src =
                      "https://placehold.co/1920x1080/E0E0E0/333333?text=Image+Error";
                  }}
                />

                {/* Image Counter */}
                {fullscreenImage.images.length > 1 && (
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-neutral-900/90 border border-neutral-700/60 text-neutral-200 px-4 py-1.5 rounded-full text-xs font-medium shadow-md">
                    {fullscreenImage.currentIndex + 1} /{" "}
                    {fullscreenImage.images.length}
                  </div>
                )}
              </div>

              {/* Next Button */}
              {fullscreenImage.images.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNextImage();
                  }}
                  className="absolute right-4 z-50 p-3 bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700/60 rounded-full transition-colors text-white focus:outline-none focus:ring-2 focus:ring-primary"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-6 h-6 text-white" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </AppLayout>
  );
}
