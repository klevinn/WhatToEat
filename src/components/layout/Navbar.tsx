import Link from "next/link";
import styles from "../styles/layout/navbar.module.css";

export default function Navbar() {
    return (
        <header className={styles.header}>
            <Link href="/" className={styles.wordmark}>
                WhatToEat.
            </Link>

            <nav className={styles.navLinks} aria-label="Main navigation">
                <Link href="/#discover-decide" className={styles.navLink}>
                    Discover
                </Link>

                <Link href="/#discover-decide" className={styles.navLink}>
                    Decide
                </Link>
            </nav>
        </header>
    );
}