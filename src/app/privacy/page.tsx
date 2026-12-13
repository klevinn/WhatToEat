"use client";

import { useEffect, useRef } from "react";
import styles from "./privacy.module.css";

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

export default function PrivacyPage() {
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
            <title>Privacy Policy | WhatToEat</title>
            <meta
                name="description"
                content="Learn how WhatToEat handles location information, search queries, and browser storage."
            />

            <div className={styles.shell}>
                <header className={styles.header}>
                    <p className={styles.eyebrow}>
                        WHATTOEAT / INFORMATION
                    </p>

                    <h1 className={styles.title}>
                        <AnimatedLetters
                            text="Privacy"
                            className={`${styles.letterReveal} ${styles.reveal}`}
                        />
                        <br />
                        <AnimatedLetters
                            text="Policy."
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
                        WhatToEat is a personal project built to make deciding
                        what to eat a little easier. This page explains what
                        information is used when you browse, search, and make
                        a shortlist.
                    </p>
                </header>

                <div className={styles.content}>
                    <aside className={`${styles.note} ${styles.reveal}`}>
                        <span className={styles.noteLabel}>
                            THE SHORT VERSION
                        </span>

                        <p>
                            You do not need an account to use WhatToEat. The app
                            does not currently include an intentional analytics
                            or advertising integration. Some information is
                            still sent to map and restaurant-data providers when
                            you use location and discovery features.
                        </p>
                    </aside>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Who operates WhatToEat</h2>

                            <p>
                                WhatToEat is currently an independently
                                developed personal project. It is not operated
                                by a registered company or a formal support
                                team. The project may be hosted publicly in the
                                future, and this policy will be updated if its
                                operation or data practices change.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Information used by the app</h2>

                            <h3>Location information</h3>
                            <p>
                                You can choose to use your device&apos;s current
                                location. This is optional and is requested only
                                after you select the current-location feature
                                in Discover. If you allow access, the browser
                                provides latitude and longitude coordinates.
                            </p>

                            <p>
                                When you run a nearby search, those coordinates,
                                together with your selected search radius and
                                food categories, are sent to the WhatToEat
                                server so it can retrieve nearby places.
                                Depending on the categories selected, the search
                                may use OpenStreetMap data services, OneMap, or
                                both.
                            </p>

                            <h3>Typed location searches</h3>
                            <p>
                                If you search for a place by typing a location,
                                the text you enter is sent to OneMap&apos;s
                                location-search service to find matching
                                Singapore locations. The app receives suggested
                                place names, addresses, and coordinates from
                                that service.
                            </p>

                            <h3>Shortlists and decision options</h3>
                            <p>
                                Your Discover shortlist and the information
                                passed from Discover to Decide are stored in
                                your browser&apos;s session storage. This allows
                                them to remain available while you move between
                                pages in the same browsing session. They are
                                not attached to an account, and the app does
                                not currently require an account or sign-in.
                                Session storage is generally cleared when the
                                browser tab or session ends.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Third-party services</h2>

                            <p>
                                Some features rely on services operated by
                                other organisations:
                            </p>

                            <ul>
                                <li>
                                    <strong>OneMap:</strong> used for typed
                                    location autocomplete and for certain
                                    nearby restaurant searches, including
                                    hawker-centre searches.
                                </li>
                                <li>
                                    <strong>OpenStreetMap data services:</strong>{" "}
                                    used for certain nearby restaurant searches,
                                    depending on the categories selected.
                                </li>
                                <li>
                                    <strong>OpenStreetMap tile servers:</strong>{" "}
                                    used to display map tiles in the Discover
                                    map. Your browser requests these map images
                                    directly.
                                </li>
                            </ul>

                            <p>
                                When your browser or the WhatToEat server
                                communicates with these providers, those
                                providers may receive technical information
                                associated with the request, such as an IP
                                address, as well as the search text or
                                geographic information needed to provide the
                                requested feature. Their handling of that
                                information is governed by their own policies
                                and practices, not this one.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Analytics, cookies, and tracking</h2>

                            <p>
                                The current project source does not include an
                                intentional analytics or advertising-tracking
                                integration. It also does not intentionally set
                                cookies for analytics or advertising purposes.
                            </p>

                            <p>
                                The app does use browser session storage for
                                shortlist and decision-flow data. This is
                                browser storage, not a tracking cookie.
                                Third-party services and any future hosting
                                provider may use or process technical
                                information under their own practices. This
                                policy will be revised if analytics,
                                advertising, or other tracking technologies
                                are introduced.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Server logs and retention</h2>

                            <p>
                                The current app code logs certain unexpected
                                errors and provider failures to help diagnose
                                problems. It is not designed to maintain user
                                accounts or a separate analytics database. The
                                app code avoids logging the raw Discover
                                request body or precise coordinates in its
                                unexpected-error handler.
                            </p>

                            <p>
                                The retention of server, network, and
                                infrastructure logs may depend on the
                                environment used to run the app. While the
                                project is developed locally, those practices
                                depend on the local environment. If the app is
                                hosted by a third party in the future, the
                                hosting provider&apos;s logging and retention
                                practices will also apply. No fixed retention
                                period is promised at this stage.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>How information is used</h2>

                            <p>
                                The information described above is used to:
                            </p>

                            <ul>
                                <li>
                                    provide location suggestions and nearby
                                    restaurant results;
                                </li>
                                <li>
                                    display map tiles and restaurant locations;
                                </li>
                                <li>
                                    keep your shortlist and Decide options
                                    available during your browsing session; and
                                </li>
                                <li>
                                    identify and diagnose technical errors.
                                </li>
                            </ul>

                            <p>
                                The current project is not designed to sell
                                personal information or use it for targeted
                                advertising.
                            </p>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Your choices</h2>

                            <ul>
                                <li>
                                    You can use typed location search instead
                                    of sharing your device location.
                                </li>
                                <li>
                                    You can choose not to use the location-based
                                    Discover feature.
                                </li>
                                <li>
                                    You can clear your shortlist by removing
                                    its entries in the app or ending the
                                    browser session.
                                </li>
                                <li>
                                    You can stop using the app at any time.
                                </li>
                            </ul>
                        </div>
                    </section>

                    <section className={`${styles.section} ${styles.reveal}`}>
                        <div className={styles.sectionInner}>
                            <h2>Changes to this policy</h2>

                            <p>
                                This policy may be updated as WhatToEat
                                develops, especially if it is hosted publicly
                                or begins using additional services. The date
                                at the top of this page indicates when it was
                                last updated. You should review this page again
                                after significant changes to the app.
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
                            text="Your privacy"
                            className={`${styles.letterReveal} ${styles.reveal}`}
                            stagger={35}
                        />
                        <br />
                        <AnimatedLetters
                            text="matters."
                            className={`${styles.letterReveal} ${styles.reveal} ${styles.closingAccent}`}
                            stagger={45}
                            startDelay={180}
                        />
                    </h2>

                    <p className={styles.closingText}>
                        Thanks for taking the time to understand how WhatToEat
                        works.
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