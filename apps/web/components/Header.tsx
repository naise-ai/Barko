"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { getCart } from "../lib/store-api";

export default function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [cartError, setCartError] = useState(false);

  useEffect(() => {
    if (["/signin", "/signup", "/forgot-password"].includes(pathname) || pathname.startsWith("/admin")) return;
    function syncCart() {
      getCart().then((cart) => {
        setCartCount(cart.lines.reduce((total, line) => total + line.quantity, 0));
        setCartError(false);
      }).catch(() => setCartError(true));
    }

    syncCart();
    window.addEventListener("barko-cart-updated", syncCart);
    return () => window.removeEventListener("barko-cart-updated", syncCart);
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
          <Link href="/shop" onClick={() => setOpen(false)}>Shop</Link>
          <Link href="/guide" onClick={() => setOpen(false)}>Dental guide</Link>
          <Link href="/support" onClick={() => setOpen(false)}>Support</Link>
          <Link href="/account" onClick={() => setOpen(false)}>Account</Link>
          <Link href="/cart" className="cart-link" onClick={() => setOpen(false)}>Cart <span aria-label={cartError ? "Cart unavailable" : `${cartCount} items`}>{cartError ? "!" : cartCount}</span></Link>
          <form action="/auth/logout" method="post"><button className="signout-button" type="submit">Sign out</button></form>
        </nav>
      </>}
    </header>
  );
}
