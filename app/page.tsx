import Journey from "@/components/Journey";
import Contact from "@/components/Contact";
import { spices } from "@/lib/spices";
import { site } from "@/lib/site";

export default function Home() {
  return (
    <>
      <header className="nav">
        <a href="#top"><img src="/logo/dhira-logo.jpeg" alt={site.name} width={72} height={72} /></a>
        <nav><a href="#range">Products</a><a href="#journey">Our process</a><a href="#contact">Contact</a></nav>
        <a className="cta" href="#contact">Request a quote</a>
      </header>
      <main id="top">
        <section className="intro dark">
          <p className="eyebrow">Indian spices, globally delivered</p>
          <h1>From the heart<br />of India to <em>everywhere.</em></h1>
          <p className="lead">Traceable, export-grade spices sourced with care and delivered with confidence.</p>
          <a className="button" href="#journey">See our journey</a>
        </section>
        <Journey />
        <section className="section" id="range">
          <p className="eyebrow">Our export range</p>
          <h2>Spices that<br />travel <em>beautifully.</em></h2>
          <div className="grid">
            {spices.map((s) => (
              <article key={s.name}>
                <div className="photo" role="img" aria-label={s.name} style={{ backgroundImage: `url(${s.image})` }} />
                <p className="mono">{s.form}</p>
                <h3>{s.name}</h3>
                <p>{s.text}</p>
                <a href="#contact">Enquire about {s.name.toLowerCase()}</a>
              </article>
            ))}
          </div>
        </section>
        <Contact />
      </main>
      <footer><span>© {new Date().getFullYear()} {site.name}</span><span>Process visuals are illustrative.</span><a href="#top">Back to top</a></footer>
    </>
  );
}
