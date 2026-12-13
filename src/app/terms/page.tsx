"use client";

import { useEffect, useRef } from "react";
import styles from "./terms.module.css";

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

export default function TermsPage() {
    const pageRef = useRef<HTMLElement>(null);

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
            <title>Terms of Use | WhatToEat</title>
            <meta
                name="description"
                content="Read the terms and conditions for using WhatToEat, a restaurant discovery and decision-making project."
            />

            <div className={styles.shell}>
                <header className={styles.header}>
                    <p className={styles.eyebrow}>
                        WHATTOEAT / INFORMATION
                    </p>

                    <h1 className={styles.title}>
                        <AnimatedLetters
                            text="Terms"
                            className={`${styles.letterReveal} ${styles.reveal}`}
                        />
                        <br />
                        <AnimatedLetters
                            text="of Use."
                            className={`${styles.letterReveal} ${styles.reveal} ${styles.titleSecondLine}`}
                            startDelay={180}
                        />
                    </h1>

                    <div className={styles.meta}>
                        <span>LAST UPDATED</span>
                        <time dateTime="2026-12-14">
                            14 DECEMBER 2026
                        </time>
                    </div>

                    <p className={`${styles.intro} ${styles.reveal}`}>
                        A few things worth knowing before using WhatToEat.
                        These terms explain how the project is intended to be
                        used, what you can expect from it, and where its
                        limitations are.
                    </p>
                </header>

                <div className={styles.content}>
                    <aside className={`${styles.note} ${styles.reveal}`}>
                        <span className={styles.noteLabel}>
                            THE SHORT VERSION
                        </span>

                        <p>
                            WhatToEat is a personal project designed to help
                            you discover restaurants and decide where to eat.
                            Restaurant information may be incomplete or
                            outdated, features may change, and the app is
                            provided while it is being developed. Please check
                            important details directly with the restaurant
                            before making plans.
                        </p>
                    </aside>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>About WhatToEat</h2>

                            <p>
                                WhatToEat is an independently developed
                                personal project focused on restaurant
                                discovery and decision-making. It allows users
                                to explore nearby places, create shortlists,
                                and use decision tools to help choose where to
                                eat.
                            </p>

                            <p>
                                It is not currently operated by a registered
                                company or a formal support team. References
                                to &quot;WhatToEat&quot;, &quot;the app&quot;,
                                &quot;we&quot;, or &quot;us&quot; in these
                                terms refer to the project and its developer.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Using the app</h2>

                            <p>
                                You may use WhatToEat for personal,
                                non-commercial restaurant discovery and
                                decision-making, subject to these terms and
                                applicable laws.
                            </p>

                            <p>
                                You are responsible for how you use the
                                information and features provided by the app.
                                In particular, you should:
                            </p>

                            <ul>
                                <li>
                                    use the app only for lawful purposes;
                                </li>
                                <li>
                                    provide accurate information when using
                                    search features;
                                </li>
                                <li>
                                    avoid interfering with the app&apos;s
                                    operation or attempting to disrupt its
                                    services; and
                                </li>
                                <li>
                                    avoid using automated methods to overload,
                                    scrape, or misuse the app or its underlying
                                    services.
                                </li>
                            </ul>

                            <p>
                                You must not use WhatToEat in a way that
                                damages the project, interferes with other
                                users&apos; access, or violates the rights of
                                others.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Restaurant information</h2>

                            <p>
                                Restaurant names, locations, categories, and
                                other listing information may come from
                                third-party data sources. Although the app is
                                designed to make discovery easier, this
                                information may be incomplete, inaccurate, or
                                outdated.
                            </p>

                            <p>
                                WhatToEat does not guarantee that a restaurant:
                            </p>

                            <ul>
                                <li>
                                    is currently open or operating;
                                </li>
                                <li>
                                    is located exactly where the map indicates;
                                </li>
                                <li>
                                    offers the listed food, services, or
                                    facilities;
                                </li>
                                <li>
                                    has the same prices, menus, or opening
                                    hours shown in a listing; or
                                </li>
                                <li>
                                    meets any particular dietary, accessibility,
                                    or personal requirements.
                                </li>
                            </ul>

                            <p>
                                Please verify important details directly with
                                the restaurant before visiting. WhatToEat is a
                                discovery and decision-making tool, not a
                                substitute for confirmation from the business
                                itself.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Third-party services</h2>

                            <p>
                                WhatToEat relies on external services and data
                                providers to support certain features,
                                including:
                            </p>

                            <ul>
                                <li>
                                    <strong>OneMap:</strong> for location
                                    search and certain location-based results.
                                </li>
                                <li>
                                    <strong>OpenStreetMap:</strong> for
                                    geographic data and map-related features.
                                </li>
                            </ul>

                            <p>
                                These services are operated independently of
                                WhatToEat. Their availability, accuracy,
                                content, and terms are outside the project&apos;s
                                direct control. Your use of features that rely
                                on these services may also be subject to their
                                respective terms and policies.
                            </p>

                            <p>
                                WhatToEat is not responsible for changes,
                                interruptions, or inaccuracies originating
                                from third-party services, to the extent
                                permitted by applicable law.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Availability and changes</h2>

                            <p>
                                WhatToEat is an evolving project. Features,
                                restaurant sources, interfaces, and other
                                parts of the app may be added, changed,
                                temporarily unavailable, or removed as
                                development continues.
                            </p>

                            <p>
                                The project is not currently provided with a
                                guaranteed uptime, service level, or permanent
                                availability commitment. Access may be
                                interrupted for maintenance, technical
                                problems, development work, or circumstances
                                outside the developer&apos;s control.
                            </p>

                            <p>
                                The project may also be suspended or
                                discontinued. Where reasonably practical,
                                significant changes to these terms will be
                                reflected on this page.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Intellectual property</h2>

                            <p>
                                Unless otherwise stated, the original design,
                                interface, written content, and code created
                                specifically for WhatToEat belong to the
                                project&apos;s developer.
                            </p>

                            <p>
                                You may use the app for its intended personal
                                purposes. You must not copy, redistribute,
                                reproduce, or commercially exploit original
                                project materials without permission, except
                                where permitted by applicable law.
                            </p>

                            <p>
                                Restaurant information, map data, logos, and
                                other third-party materials may belong to
                                their respective owners and remain subject to
                                their own licences and terms. Nothing on this
                                page transfers ownership of those materials
                                to WhatToEat.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Privacy</h2>

                            <p>
                                Your use of WhatToEat is also subject to its
                                Privacy Policy, which explains how information
                                is handled when you use the app&apos;s
                                location, search, map, and shortlist features.
                            </p>

                            <p>
                                You can read it on the{" "}
                                <a href="/privacy">Privacy Policy page</a>.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Disclaimers and limitations</h2>

                            <p>
                                WhatToEat is provided on an
                                &quot;as is&quot; and &quot;as available&quot;
                                basis while it is being developed. To the
                                extent permitted by applicable law, no
                                guarantee is made that the app will always be
                                available, error-free, accurate, or suitable
                                for every purpose.
                            </p>

                            <p>
                                The app is intended as a convenience tool.
                                Decisions made using restaurant listings,
                                location results, or decision features remain
                                your responsibility. You should independently
                                verify information that matters to your plans.
                            </p>

                            <p>
                                Nothing in these terms excludes or limits any
                                rights, guarantees, or responsibilities that
                                cannot legally be excluded or limited under
                                applicable law.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Changes to these terms</h2>

                            <p>
                                These terms may be updated as WhatToEat
                                develops or its features and services change.
                                The date at the top of this page indicates
                                when the terms were last updated.
                            </p>

                            <p>
                                If you continue using the app after updated
                                terms are published, you should review the
                                revised version. If you do not agree with
                                the terms, you should stop using the app.
                            </p>
                        </div>
                    </section>

                    <section
                        className={`${styles.section} ${styles.contact} ${styles.reveal}`}
                    >
                        <div className={styles.sectionInner}>
                            <h2>Contact</h2>

                            <p>
                                WhatToEat does not currently have a dedicated
                                contact email or support channel. A contact
                                method will be added before the project is made
                                publicly available.
                            </p>
                        </div>
                    </section>
                </div>

                <section className={`${styles.closing} ${styles.reveal}`}>
                    <p className={styles.eyebrow}>
                        GOOD FOOD. LESS GUESSWORK.
                    </p>

                    <h2 className={styles.closingTitle}>
                        <AnimatedLetters
                            text="Find your"
                            className={`${styles.letterReveal} ${styles.reveal}`}
                            stagger={35}
                        />
                        <br />
                        <AnimatedLetters
                            text="next favourite."
                            className={`${styles.letterReveal} ${styles.reveal} ${styles.closingAccent}`}
                            stagger={35}
                            startDelay={180}
                        />
                    </h2>

                    <p className={styles.closingText}>
                        Thanks for using WhatToEat. Here&apos;s to making the
                        next food decision a little easier.
                    </p>
                </section>

                <footer className={`${styles.pageFooter} ${styles.reveal}`}>
                    <span>WHATTOEAT.</span>
                    <span>MADE WITH CARE.</span>
                </footer>
            </div>
        </main>
    );
}