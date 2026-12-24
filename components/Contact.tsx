"use client";
import { site } from "@/lib/site";
import { spices } from "@/lib/spices";

export default function Contact() {
  // Until the backend exists, this opens a ready-written email draft.
  const send = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const body = [...d].map(([k, v]) => `${k}: ${v}`).join("\n");
    location.href = `mailto:${site.email}?subject=${encodeURIComponent("Enquiry: " + d.get("Product"))}&body=${encodeURIComponent(body)}`;
  };
  return (
    <section className="section contact" id="contact">
      <div>
        <p className="eyebrow">Begin your import journey</p>
        <h2>Let’s move<br />something <em>remarkable.</em></h2>
        <p className="lead" style={{ color: "inherit" }}>Tell us what you need and our export desk will get back to you.</p>
        <a className="cta" href={`mailto:${site.email}`}>{site.email}</a>
      </div>
      <form onSubmit={send}>
        <label>Name<input name="Name" required /></label>
        <label>Business email<input name="Email" type="email" required /></label>
        <label>Product<select name="Product">{spices.map((s) => <option key={s.name}>{s.name}</option>)}</select></label>
        <label>Requirement<textarea name="Requirement" placeholder="Quantity, destination, preferred grade" /></label>
        <button className="button">Open email draft</button>
      </form>
    </section>
  );
}
