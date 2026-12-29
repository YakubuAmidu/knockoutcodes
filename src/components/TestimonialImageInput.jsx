import { useEffect, useId, useRef, useState } from "react";
import styled from "styled-components";
import { Upload, X } from "lucide-react";
import { testimonialUploadError } from "../../utils/testimonialPolicy.js";

export default function TestimonialImageInput({ file, onChange, onError, disabled = false, label = "Upload an image (optional)" }) {
  const input = useRef(null);
  const id = useId();
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (!file) {
      setPreview("");
      if (input.current) input.current.value = "";
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(event) {
    const selected = event.target.files?.[0] || null;
    const error = testimonialUploadError(selected);
    if (error) {
      event.target.value = "";
      onChange(null);
      onError(error);
      return;
    }
    onChange(selected);
    onError("");
  }

  return (
    <UploadField>
      <label htmlFor={id}>{label}</label>
      <Zone>
        {file && preview ? (
          <Preview src={preview} alt="Selected image preview" />
        ) : <Upload size={24} aria-hidden="true" />}
        <div>
          <FileInput ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp"
            onChange={choose} disabled={disabled} aria-describedby={`${id}-hint`} />
          <small id={`${id}-hint`}>JPG, PNG or WebP · Maximum 5 MB</small>
          {file && <Remove type="button" disabled={disabled} onClick={() => { onChange(null); onError(""); }}>
            <X size={15} aria-hidden="true" /> Remove selected image
          </Remove>}
        </div>
      </Zone>
    </UploadField>
  );
}

const UploadField = styled.div`
  display: grid; gap: .45rem; min-width: 0;
  > label { font-size: .87rem; font-weight: 750; color: var(--kc-text); }
`;
const Zone = styled.div`
  display: flex; align-items: center; gap: .9rem; padding: .95rem;
  border: 1px dashed var(--kc-accent); border-radius: 14px;
  background: var(--kc-panel); color: var(--kc-text); min-width: 0;
  > svg { flex: 0 0 auto; color: var(--kc-accent); }
  > div { display: grid; min-width: 0; flex: 1; gap: .45rem; }
  small { color: var(--kc-muted); font-size: .76rem; line-height: 1.5; }
  @media(max-width: 390px) { align-items: start; padding: .75rem; gap: .5rem; }
`;
const FileInput = styled.input`
  width: 100%; min-width: 0; color: var(--kc-text); font: inherit; font-size: .83rem;
  &::file-selector-button {
    color: #2f1b12; background: #d6b69f; font: inherit; font-weight: 800;
    border: 0; border-radius: 8px; padding: .6rem .7rem; margin-right: .55rem; cursor: pointer;
  }
  &:focus-visible { outline: 2px solid var(--kc-accent); outline-offset: 2px; }
  &:disabled { opacity: .65; }
`;
const Preview = styled.img`
  flex: 0 0 60px; width: 60px; height: 60px; border-radius: 12px; object-fit: cover;
`;
const Remove = styled.button`
  width: fit-content; display: inline-flex; align-items: center; gap: .35rem;
  background: transparent; color: var(--kc-danger); font: inherit; font-size: .8rem;
  font-weight: 700; padding: .3rem 0;
  &:disabled { opacity: .65; }
`;
