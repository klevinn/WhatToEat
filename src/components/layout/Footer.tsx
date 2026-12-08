import Link from "next/link";
import styles from "../styles/layout/footer.module.css";

export default function Footer() {
    return (
        <footer className={styles.footer}>
            <div className={styles.footerMain}>
                <div className={styles.brand}>
                    <Link href="/" className={styles.wordmark}>
                        WhatToEat.
                    </Link>

                    <p className={styles.tagline}>
                        MADE FOR THE INDECISIVE.
                    </p>
                </div>

                <div className={styles.footerGroup}>
                    <span className={styles.footerHeading}>EXPLORE</span>

                    <Link href="/#discover-decide">Discover</Link>
                    <Link href="/#discover-decide">Decide</Link>
                </div>

                <div className={styles.footerGroup}>
                    <span className={styles.footerHeading}>INFORMATION</span>

                    <Link href="/privacy">Privacy Policy</Link>
                    <Link href="/terms">Terms of Use</Link>
                    <Link href="/contact">Contact</Link>
                </div>
            </div>

            <div className={styles.footerBottom}>
                <span>© 2026 WhatToEat.</span>
                <span>MADE FOR THE INDECISIVE.</span>
            </div>
        </footer>
    );
}