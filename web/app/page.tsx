import { Features } from "@/components/home/features";
import { Footer } from "@/components/home/footer";
import { Hero, TopBar } from "@/components/home/hero";
import { readContact } from "@/lib/contact";

export default function HomePage() {
  const contact = readContact();
  return (
    <>
      <TopBar contact={contact} />
      <main>
        <Hero />
        <Features />
      </main>
      <Footer contact={contact} />
    </>
  );
}
