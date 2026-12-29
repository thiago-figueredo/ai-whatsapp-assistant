import { Features } from "@/components/home/features";
import { Footer } from "@/components/home/footer";
import { Hero, TopBar } from "@/components/home/hero";

export default function HomePage() {
  return (
    <>
      <TopBar />
      <main>
        <Hero />
        <Features />
      </main>
      <Footer />
    </>
  );
}
