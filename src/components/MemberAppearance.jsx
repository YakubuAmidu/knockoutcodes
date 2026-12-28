import { useId } from "react";
import styled from "styled-components";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeModeContext.jsx";

const options = [
  { mode: "dark", label: "Dark mode", description: "Rich cocoa and bronze", preview: { background: "#21140e", panel: "#392317", text: "#fff9f2", muted: "#c9ae99", accent: "#d6b69f" } },
  { mode: "light", label: "Light mode", description: "Warm ivory and soft brown", preview: { background: "#fff9f2", panel: "#f0e1d3", text: "#2f1b12", muted: "#775742", accent: "#a16d46" } },
];

export default function MemberAppearance() {
  const { isAuthenticated } = useAuth();
  const { mode, setMode } = useThemeMode();
  const headingId = useId();
  if (!isAuthenticated) return null;

  return (
    <AppearanceSection aria-labelledby={headingId}>
      <Heading>
        <div>
          <h2 id={headingId}>Appearance</h2>
          <p>Choose your preferred website theme.</p>
        </div>
        <CurrentTheme aria-live="polite">{mode === "dark" ? "Dark" : "Light"} mode active</CurrentTheme>
      </Heading>
      <Options role="group" aria-label="Color theme">
        {options.map((option) => {
          const selected = mode === option.mode;
          return (
            <ThemeOption key={option.mode} type="button" aria-pressed={selected} onClick={() => setMode(option.mode)} $selected={selected}>
              <Preview aria-hidden="true" $colors={option.preview}>
                <PreviewHeader><span>KC</span><i/><i/></PreviewHeader>
                <PreviewBody>
                  <PreviewSide><i/><i/><i/></PreviewSide>
                  <PreviewMain><strong>My account</strong><i/><PreviewTiles><span/><span/></PreviewTiles><b/></PreviewMain>
                </PreviewBody>
              </Preview>
              <OptionMeta>
                <div><strong>{option.label}</strong><span>{option.description}</span></div>
                <SelectIndicator $selected={selected} aria-hidden="true">{selected ? "✓" : ""}</SelectIndicator>
              </OptionMeta>
            </ThemeOption>
          );
        })}
      </Options>
      <SavedNote>Your choice is saved in this browser and takes effect immediately.</SavedNote>
    </AppearanceSection>
  );
}

const AppearanceSection = styled.section`
  --ap-background: ${({ theme }) => theme.mode === "light" ? "#fff9f2" : "#24160f"};
  --ap-panel: ${({ theme }) => theme.mode === "light" ? "#f5e9dc" : "#382317"};
  --ap-text: ${({ theme }) => theme.mode === "light" ? "#2f1b12" : "#fff9f2"};
  --ap-muted: ${({ theme }) => theme.mode === "light" ? "#75503a" : "#cdb19e"};
  --ap-accent: ${({ theme }) => theme.mode === "light" ? "#875a37" : "#d6b69f"};
  --ap-shadow: ${({ theme }) => theme.mode === "light" ? "rgba(72,42,25,.12)" : "rgba(0,0,0,.33)"};
  grid-column: 1 / -1;
  padding: clamp(18px, 3vw, 28px);
  border-radius: 24px;
  background: radial-gradient(ellipse at top right, var(--ap-panel), transparent 55%), var(--ap-background);
  box-shadow: 0 12px 32px var(--ap-shadow);
  color: var(--ap-text);
  min-width: 0;
  & * { box-sizing: border-box; }
`;
const Heading = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 14px; margin-bottom: 20px;
  h2 { color: var(--ap-text); margin: 0 0 5px; font-size: clamp(22px, 3vw, 29px); font-weight: 850; letter-spacing: -.045em; line-height: 1.2; }
  p { color: var(--ap-muted); margin: 0; font-size: 13px; line-height: 1.5; }
  @media (max-width: 470px) { align-items: flex-start; flex-direction: column; }
`;
const CurrentTheme = styled.span`
  color: var(--ap-accent); background: var(--ap-panel); padding: 9px 12px; border-radius: 999px;
  font-size: 11px; font-weight: 800; white-space: nowrap;
`;
const Options = styled.div`
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15px;
  @media (max-width: 570px) { grid-template-columns: 1fr; }
`;
const ThemeOption = styled.button`
  text-align: left; display: grid; gap: 13px; width: 100%; min-width: 0;
  padding: 12px; border: 0; border-radius: 18px; cursor: pointer;
  background: var(--ap-panel); color: var(--ap-text);
  box-shadow: ${({ $selected }) => $selected ? "0 0 0 2px var(--ap-accent), 0 8px 18px var(--ap-shadow)" : "0 5px 15px var(--ap-shadow)"};
  transition: transform .18s ease, box-shadow .18s ease;
  &:hover { transform: translateY(-2px); }
  &:focus-visible { outline: 2px solid var(--ap-accent); outline-offset: 4px; }
  @media (prefers-reduced-motion: reduce) { transition: none; &:hover { transform: none; } }
`;
const Preview = styled.div`
  --pv-bg: ${({ $colors }) => $colors.background};
  --pv-panel: ${({ $colors }) => $colors.panel};
  --pv-text: ${({ $colors }) => $colors.text};
  --pv-muted: ${({ $colors }) => $colors.muted};
  --pv-accent: ${({ $colors }) => $colors.accent};
  background: var(--pv-bg); color: var(--pv-text);
  height: clamp(108px, 16vw, 154px); border-radius: 11px; overflow: hidden;
  display: flex; flex-direction: column;
`;
const PreviewHeader = styled.div`
  height: 32px; flex: 0 0 32px; display: flex; align-items: center; gap: 7px; padding: 6px 10px;
  background: var(--pv-panel);
  span { font-size: 9px; font-weight: 900; color: var(--pv-text); margin-right: auto; }
  i { width: 18px; height: 4px; border-radius: 8px; background: var(--pv-muted); opacity: .75; }
`;
const PreviewBody = styled.div`display: flex; flex: 1; min-height: 0; gap: 8px; padding: 8px;`;
const PreviewSide = styled.div`
  width: 24%; max-width: 48px; padding: 8px 5px; background: var(--pv-panel); border-radius: 6px; display: grid; align-content: start; gap: 8px;
  i { height: 4px; border-radius: 7px; background: var(--pv-accent); opacity: .7; }
`;
const PreviewMain = styled.div`
  min-width: 0; flex: 1; display: grid; grid-template-rows: auto 4px 1fr 8px; gap: 7px;
  strong { font-size: 11px; line-height: 1.2; font-weight: 850; color: var(--pv-text); }
  i { display: block; width: 58%; height: 4px; background: var(--pv-muted); border-radius: 8px; opacity: .7; }
  b { display: block; width: 46%; background: var(--pv-accent); border-radius: 5px; }
`;
const PreviewTiles = styled.div`
  display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; min-height: 0;
  span { background: var(--pv-panel); border-radius: 6px; }
`;
const OptionMeta = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 3px 3px;
  div { display: grid; gap: 4px; min-width: 0; }
  strong { color: var(--ap-text); font: inherit; font-size: 14px; font-weight: 850; }
  span { color: var(--ap-muted); font-size: 11px; line-height: 1.35; }
`;
const SelectIndicator = styled.span`
  flex: 0 0 23px; width: 23px; height: 23px; display: grid; place-items: center;
  border-radius: 50%; background: ${({ $selected }) => $selected ? "var(--ap-accent)" : "transparent"};
  box-shadow: 0 0 0 1px var(--ap-accent); color: var(--ap-background) !important; font-size: 14px !important; font-weight: 950;
`;
const SavedNote = styled.p`
  margin: 15px 0 0; color: var(--ap-muted); font-size: 12px; line-height: 1.55;
`;
