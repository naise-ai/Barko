"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { getCart } from "../lib/store-api";

export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (["/signin", "/signup", "/forgot-password"].includes(pathname) || pathname.startsWith("/admin")) return;
    let active = true;
    async function syncCart() {
      try {
        const response = await fetch("/auth/session", { cache: "no-store" });
        if (!response.ok || !(await response.json()).authenticated) throw new Error("Not signed in");
        const cart = await getCart();
        if (!active) return;
        setSignedIn(true);
        setCartCount(cart.lines.reduce((total, line) => total + line.quantity, 0));
      } catch {
        if (!active) return;
        setSignedIn(false);
        setCartCount(0);
      }
    }

    syncCart();
    window.addEventListener("barko-cart-updated", syncCart);
    return () => {
      active = false;
      window.removeEventListener("barko-cart-updated", syncCart);
    };
  }, [pathname]);

  if (pathname.startsWith("/admin")) return null;

  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="Barko home">
        <span className="brand-mark" aria-hidden="true">B</span>
        <span>Barko</span>
      </Link>
      {!["/signin", "/signup", "/forgot-password"].includes(pathname) && <>
        <button className="menu-button" type="button" aria-expanded={open} aria-label="Toggle navigation" onClick={() => setOpen(!open)}>
          <span />
          <span />
        </button>
        <nav className={open ? "nav open" : "nav"} aria-label="Main navigation">
          <Link href="/services" onClick={() => setOpen(false)}>Services</Link>
          <Link href="/about" onClick={() => setOpen(false)}>About</Link>
          <Link href="/blog" onClick={() => setOpen(false)}>Insights</Link>
          <Link href="/faqs" onClick={() => setOpen(false)}>FAQs</Link>
          <Link href="/support" onClick={() => setOpen(false)}>Contact</Link>
          {signedIn ? (
            <>
              <Link href="/account" onClick={() => setOpen(false)}>Account</Link>
              <Link href="/cart" className="cart-link" onClick={() => setOpen(false)}>Cart <span aria-label={`${cartCount} items`}>{cartCount}</span></Link>
              <form action="/auth/logout" method="post"><button className="signout-button" type="submit">Sign out</button></form>
            </>
          ) : <Link href="/signin" onClick={() => setOpen(false)}>Sign in</Link>}
        </nav>
      </>}
    </header>
  );
}
