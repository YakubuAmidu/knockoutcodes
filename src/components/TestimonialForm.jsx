import { useEffect, useRef, useState } from "react";
import styled, { css, keyframes } from "styled-components";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import axiosInstance from "../../utils/axiosInstance";
import { testimonialRating, testimonialUploadError } from "../../utils/testimonialPolicy.js";
import { useToast } from "./Toast";
import TestimonialImageInput from "./TestimonialImageInput.jsx";

const initialForm = { name: "", message: "", rating: 5, website: "" };

export default function TestimonialForm({ onSubmitted }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(initialForm);
  const [image, setImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [finished, setFinished] = useState(false);
  const lock = useRef(false);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  function change(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: name === "rating" ? Number(value) : value }));
    setNotice("");
  }

  async function submit(e) {
    e.preventDefault();
    if (lock.current || finished) return;
    const name = form.name.trim(), message = form.message.trim();
    if (name.length < 2 || name.length > 80) return setNotice("Enter a display name of 2 to 80 characters.");
    if (message.length < 3 || message.length > 1200) return setNotice("Enter a testimonial of 3 to 1200 characters.");
    if (!testimonialRating(form.rating)) return setNotice("Select a rating from 1 to 5.");
    const imageError = testimonialUploadError(image);
    if (imageError) return setNotice(imageError);
    lock.current = true;
    setSubmitting(true);
    setNotice("");
    try {
      const fields = new FormData();
      fields.append("name", name);
      fields.append("message", message);
      fields.append("rating", String(form.rating));
      fields.append("website", form.website);
      if (image) fields.append("image", image);
      const { data } = await axiosInstance.post("/testimonials", fields);
      if (data?.success !== true) throw new Error("Unexpected response.");
      if (!live.current) return;
      setFinished(true);
      setForm(initialForm);
      setImage(null);
      showToast("Testimonial submitted for moderation.", "success");
      onSubmitted?.();
    } catch (error) {
      if (!live.current) return;
      if (error?.response?.status === 409) {
        setFinished(true);
        setNotice("You already have a submitted testimonial. Contact support if you need it updated.");
      } else {
        setNotice(error?.response?.data?.message || "Could not confirm submission. Please try again; only one testimonial per account is allowed.");
      }
    } finally {
      lock.current = false;
      if (live.current) setSubmitting(false);
    }
  }

  return (
    <Panel>
      <Intro>
        <span>SHARE YOUR EXPERIENCE</span>
        <h2>Your story could inspire the next fighter.</h2>
        <p>Tell us about your experience with KnockoutCodes. Your display name, rating, testimonial and optional image may be published after moderation.</p>
        <Protection><ShieldCheck size={21} aria-hidden="true" />
          <div><strong>Reviewed before publishing</strong><p>One submission per account. Do not include private contact or payment details.</p></div>
        </Protection>
      </Intro>
      {finished ? (
        <Confirmation role="status">
          <CheckCircle2 size={32} aria-hidden="true" />
          <h3>{notice ? "Testimonial already submitted" : "Thank you for sharing."}</h3>
          <p>{notice || "Your testimonial is awaiting administrator review. It will appear publicly only if approved."}</p>
        </Confirmation>
      ) : <Form onSubmit={submit} aria-busy={submitting}>
        <Trap>
          <label htmlFor="kc-testimonial-website">Leave this field empty</label>
          <input id="kc-testimonial-website" name="website" tabIndex={-1}
            autoComplete="off" aria-hidden="true" value={form.website} onChange={change} />
        </Trap>
        <Grid>
          <Field>
            <span>Your display name</span>
            <Input name="name" value={form.name} onChange={change} maxLength={80}
              placeholder="Name shown publicly" autoComplete="nickname" disabled={submitting} required />
          </Field>
          <Field>
            <span>Rating</span>
            <Select name="rating" value={form.rating} onChange={change} disabled={submitting}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} {n} {n === 1 ? "star" : "stars"}</option>)}
            </Select>
          </Field>
        </Grid>
        <TestimonialImageInput file={image} onChange={setImage} onError={setNotice} disabled={submitting} />
        <Field>
          <span>Your testimonial</span>
          <Textarea name="message" value={form.message} onChange={change} maxLength={1200} minLength={3}
            placeholder="What was your experience? What improved?" disabled={submitting} required
            aria-describedby="kc-testimonial-count" />
          <Counter id="kc-testimonial-count" $danger={1200 - form.message.length < 80}>{1200 - form.message.length} characters left</Counter>
        </Field>
        {notice && <Error role="alert">{notice}</Error>}
        <Submit type="submit" disabled={submitting}>
          {submitting && <Spinner aria-hidden="true" />}
          {submitting ? "Submitting…" : "Submit testimonial"}
        </Submit>
      </Form>}
    </Panel>
  );
}

const Panel = styled.div`
  display: grid;
  grid-template-columns: minmax(0, .82fr) minmax(0, 1.18fr);
  align-items: start;
  gap: clamp(1.6rem, 5vw, 3.5rem);
  padding: clamp(1.3rem, 4.4vw, 3rem);
  background: var(--kc-panel-gradient);
  border: 1px solid var(--kc-line);
  border-radius: 28px;
  box-shadow: var(--kc-shadow);
  color: var(--kc-text);
  @media(max-width: 780px) { grid-template-columns: minmax(0, 1fr); }
`;
const Intro = styled.div`
  > span { font-size: .73rem; font-weight: 800; letter-spacing: .13em; color: var(--kc-accent); }
  h2 { font-size: clamp(1.8rem, 4vw, 2.85rem); margin: .7rem 0 1rem; letter-spacing: -.045em; line-height: 1.12; color: var(--kc-text); }
  p { color: var(--kc-muted); line-height: 1.72; margin: 0; }
`;
const Protection = styled.div`
  margin-top: 1.7rem; display: flex; align-items: flex-start; gap: .75rem;
  padding: 1.1rem; border-radius: 18px; background: var(--kc-inset);
  svg { color: var(--kc-accent); flex: 0 0 auto; }
  strong { display: block; color: var(--kc-text); font-size: .9rem; }
  p { line-height: 1.5; font-size: .82rem; margin-top: .25rem; }
`;
const Form = styled.form`display: grid; gap: 1.1rem; min-width: 0; position: relative;`;
const Grid = styled.div`
  display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: .9rem;
  @media(max-width: 510px) { grid-template-columns: minmax(0, 1fr); }
`;
const Field = styled.label`
  min-width: 0; display: grid; gap: .45rem;
  > span { font-size: .87rem; font-weight: 750; color: var(--kc-text); }
  small { color: var(--kc-muted); font-weight: 500; }
`;
const field = css`
  box-sizing: border-box; width: 100%; min-width: 0; min-height: 48px;
  border: 1px solid var(--kc-line); border-radius: 13px;
  background: var(--kc-panel); color: var(--kc-text);
  padding: .9rem .95rem; font: inherit; font-size: 1rem;
  &::placeholder { color: var(--kc-muted); opacity: .82; }
  &:focus { outline: 2px solid var(--kc-accent); outline-offset: 2px; }
  &:disabled { opacity: .65; cursor: not-allowed; }
`;
const Input = styled.input`${field}`;
const Select = styled.select`${field} option { color: var(--kc-text); background: var(--kc-panel); }`;
const Textarea = styled.textarea`${field} min-height: 150px; resize: vertical;`;
const Counter = styled.small`
  text-align: right; font-variant-numeric: tabular-nums;
  color: ${({ $danger }) => $danger ? "var(--kc-danger)" : "var(--kc-muted)"};
`;
const Trap = styled.div`
  position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden;
  clip-path: inset(100%); opacity: 0; pointer-events: none;
`;
const Error = styled.p`
  color: var(--kc-danger); background: var(--kc-inset); padding: .85rem;
  line-height: 1.5; border-radius: 12px; margin: 0; font-size: .9rem;
`;
const spin = keyframes`to { transform: rotate(360deg); }`;
const Spinner = styled.span`
  width: 20px; height: 20px; border: 2px solid #2f1b1240; border-top-color: #2f1b12;
  border-radius: 50%; animation: ${spin} .8s linear infinite;
  @media(prefers-reduced-motion: reduce) { animation: none; }
`;
const Submit = styled.button`
  min-height: 52px; display: flex; gap: .6rem; align-items: center; justify-content: center;
  background: #d6b69f; color: #2f1b12; padding: .95rem 1.2rem;
  border-radius: 14px; font-weight: 850; border: none;
  &:hover:not(:disabled) { background: #ead0b5; }
  &:disabled { opacity: .65; cursor: not-allowed; }
`;
const Confirmation = styled.div`
  border-radius: 20px; padding: 1.5rem; background: var(--kc-inset); color: var(--kc-text);
  svg { color: var(--kc-positive); }
  h3 { margin: .75rem 0 .5rem; font-size: 1.25rem; }
  p { margin: 0; color: var(--kc-muted); line-height: 1.7; }
`;
