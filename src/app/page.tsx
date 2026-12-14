
"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import styles from "./styles/page.module.css";

type Meal = "BREAKFAST" | "LUNCH" | "DINNER";

function getCurrentMeal(): Meal {
  const hour = new Date().getHours();

  if (hour >= 5 && hour < 11) return "BREAKFAST";
  if (hour >= 11 && hour < 16) return "LUNCH";

  return "DINNER";
}

const foodImages = {
  hero: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=2400&q=90",
  discover:
    "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=1200&q=85",
  decide:
    "https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1200&q=85",
  walkthrough:
    "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1800&q=85",
};

function AnimatedLetters({
  text,
  className = "",
  stagger = 45,
  startDelay = 0,
}: {
  text: string;
  className?: string;
  stagger?: number;
  startDelay?: number;
}) {
  return (
    <span className={className} aria-label={text}>
      {Array.from(text).map((character, index) => (
        <span
          key={`${character}-${index}`}
          className={styles.letter}
          aria-hidden="true"
          style={{
            animationDelay: `${startDelay + index * stagger}ms`,
          }}
        >
          {character === " " ? "\u00A0" : character}
        </span>
      ))}
    </span>
  );
}

export default function HomePage() {
  const [meal, setMeal] = useState<Meal>("LUNCH");
  const pageRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const updateMeal = () => setMeal(getCurrentMeal());

    updateMeal();

    const interval = window.setInterval(updateMeal, 60_000);

    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let frameId = 0;

    const updateScrollEffects = () => {
      cancelAnimationFrame(frameId);

      frameId = requestAnimationFrame(() => {
        const hero = heroRef.current;

        if (!hero) return;

        const heroHeight = hero.offsetHeight;
        const progress = Math.min(
          1,
          Math.max(0, window.scrollY / (heroHeight * 0.65)),
        );

        hero.style.setProperty("--scroll-progress", progress.toString());
        hero.style.setProperty("--scroll-blur", `${progress * 6}px`);
        hero.style.setProperty("--hero-shift", `${progress * 35}px`);
        hero.style.setProperty(
          "--gradient-height",
          `${34 + progress * 66}%`,
        );
        hero.style.setProperty(
          "--gradient-opacity",
          `${0.3 + progress * 0.7}`,
        );
      });
    };

    updateScrollEffects();

    window.addEventListener("scroll", updateScrollEffects, {
      passive: true,
    });

    window.addEventListener("resize", updateScrollEffects);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", updateScrollEffects);
      window.removeEventListener("resize", updateScrollEffects);
    };
  }, []);

  useEffect(() => {
    const page = pageRef.current;

    if (!page) return;

    const elements = page.querySelectorAll<HTMLElement>(
      `.${styles.reveal}`,
    );

    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => {
        element.classList.add(styles.visible);
      });

      return;
    }

    const observer = new IntersectionObserver(
      (entries, currentObserver) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add(styles.visible);
            currentObserver.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0,
        rootMargin: "300px 0px 300px 0px",
      },
    );

    elements.forEach((element) => observer.observe(element));

    page.dataset.motionReady = "true";

    return () => {
      observer.disconnect();
      delete page.dataset.motionReady;
    };
  }, []);

  return (
    <main ref={pageRef} className={styles.page}>
      {/* HERO */}
      <section className={styles.hero} id="top" ref={heroRef}>
        <div className={styles.heroImage} />
        <div className={styles.heroOverlay} />

        <div className={styles.heroContent}>
          <p className={`${styles.eyebrow} ${styles.heroLabel}`}>
            GOOD FOOD. LESS GUESSWORK.
          </p>

          <h1 className={`${styles.display} ${styles.heroTitle}`}>
            <AnimatedLetters
              text="WHAT'S FOR"
              className={styles.heroTitleTop}
              stagger={65}
              startDelay={350}
            />

            <AnimatedLetters
              key={meal}
              text={`${meal}?`}
              className={styles.heroTitleMeal}
              stagger={65}
              startDelay={700}
            />
          </h1>
        </div>

        <div className={`${styles.heroBottom} ${styles.eyebrow}`}>
          <span className={styles.scrollLine} />
          SCROLL TO EXPLORE
          <span className={styles.scrollLine} />
        </div>
      </section>

      {/* DISCOVER / DECIDE */}
      <section
        className={`${styles.paperSection} ${styles.choiceSection}`}
        id="discover-decide"
      >
        <div className={styles.sectionHeading}>
          <p
            className={`${styles.eyebrow} ${styles.rustText} ${styles.reveal}`}
          >
            TWO WAYS TO FIND YOUR NEXT MEAL
          </p>

          <h2
            className={`${styles.display} ${styles.reveal} ${styles.letterReveal}`}
          >
            <AnimatedLetters text="NOT SURE WHAT" stagger={35} />
            <br />
            <AnimatedLetters text="TO EAT?" stagger={45} />
          </h2>

          <p className={styles.reveal}>
            We&apos;ve got two ways to help you out.
          </p>
        </div>

        <div className={styles.featureGrid}>
          <a
            href="/discover"
            className={`${styles.featureCard} ${styles.reveal}`}
          >
            <div
              className={styles.featureImage}
              style={{
                backgroundImage: `url("${foodImages.discover}")`,
              }}
            />

            <div className={styles.featureContent}>
              <span className={`${styles.eyebrow} ${styles.featureNumber}`}>
                EXPLORE
              </span>

              <h3 className={`${styles.display} ${styles.featureTitle}`}>
                DISCOVER
              </h3>

              <p className={styles.featureDescription}>
                Find something delicious nearby.
              </p>

              <span className={styles.featureArrow}>↗</span>
            </div>
          </a>

          <a
            href="/decide"
            className={`${styles.featureCard} ${styles.reveal}`}
          >
            <div
              className={styles.featureImage}
              style={{
                backgroundImage: `url("${foodImages.decide}")`,
              }}
            />

            <div className={styles.featureContent}>
              <span className={`${styles.eyebrow} ${styles.featureNumber}`}>
                CHOOSE
              </span>

              <h3 className={`${styles.display} ${styles.featureTitle}`}>
                DECIDE
              </h3>

              <p className={styles.featureDescription}>
                Too many options? Let&apos;s narrow them down.
              </p>

              <span className={styles.featureArrow}>↗</span>
            </div>
          </a>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className={styles.walkthrough}>
        <div className={styles.walkthroughInner}>
          <div>
            <p
              className={`${styles.eyebrow} ${styles.rustText} ${styles.reveal}`}
            >
              SIMPLE AS THAT
            </p>

            <h2
              className={`${styles.display} ${styles.walkthroughTitle} ${styles.reveal} ${styles.letterReveal}`}
            >
              <AnimatedLetters text="GOOD FOOD." stagger={45} />
              <br />
              <AnimatedLetters text="NO GUESSWORK." stagger={45} />
            </h2>

            <p className={`${styles.walkthroughDescription} ${styles.reveal}`}>
              Whether you know exactly what you want or have
              absolutely no idea, we make getting to your next
              meal a little easier.
            </p>

            <div className={styles.steps}>
              <div className={`${styles.step} ${styles.reveal}`}>
                <span className={styles.stepNumber}>01</span>
                <span className={styles.stepText}>
                  Explore your options
                </span>
              </div>

              <div className={`${styles.step} ${styles.reveal}`}>
                <span className={styles.stepNumber}>02</span>
                <span className={styles.stepText}>
                  Narrow it down
                </span>
              </div>

              <div className={`${styles.step} ${styles.reveal}`}>
                <span className={styles.stepNumber}>03</span>
                <span className={styles.stepText}>
                  Enjoy your meal
                </span>
              </div>
            </div>
          </div>

          <div className={`${styles.walkthroughImage} ${styles.reveal}`}>
            <Image
              src={foodImages.walkthrough}
              alt="A beautifully arranged restaurant dining table"
              width={1800}
              height={1200}
              unoptimized
              sizes="(max-width: 640px) 100vw, 50vw"
            />
          </div>
        </div>
      </section>

      {/* CLOSING */}
      <section className={`${styles.paperSection} ${styles.closing}`}>
        <p
          className={`${styles.eyebrow} ${styles.rustText} ${styles.reveal}`}
        >
          YOUR NEXT MEAL IS WAITING
        </p>

        <h2
          className={`${styles.display} ${styles.reveal} ${styles.letterReveal}`}
        >
          <AnimatedLetters text="SO, WHAT ARE" stagger={40} />
          <br />
          <AnimatedLetters text="WE EATING?" stagger={40} />
        </h2>

        <div className={`${styles.closingLinks} ${styles.reveal}`}>
          <a href="/discover">Discover ↗</a>
          <a href="/decide">Decide ↗</a>
        </div>
      </section>
    </main>
  );
}
