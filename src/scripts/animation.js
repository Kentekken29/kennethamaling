import { FallingLeaves } from "falling-leaves";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

new FallingLeaves({
  shapes: ["maple", "oak", "ginkgo", "birch", "oval"],
});

gsap.to("#scroll-progress", {
  scaleX: 1,
  ease: "none",
  scrollTrigger: {
    trigger: document.documentElement,
    start: "top top",
    end: "bottom bottom",
    scrub: true,
  },
});
