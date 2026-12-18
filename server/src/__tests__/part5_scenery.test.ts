import { describe, it } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

describe('Part 5 - Scenery Background & Theme Tokens', () => {
  const clientDir = path.resolve(process.cwd(), '../client');
  const scenePath = path.join(clientDir, 'src/components/common/SceneBackground.tsx');
  const cssPath = path.join(clientDir, 'src/index.css');

  const sceneSource = fs.readFileSync(scenePath, 'utf8');
  const cssSource = fs.readFileSync(cssPath, 'utf8');

  // Helper to compute relative luminance per WCAG 2.1
  function getLuminance(r: number, g: number, b: number): number {
    const [rs, gs, bs] = [r, g, b].map(c => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  }

  function getContrastRatio(l1: number, l2: number): number {
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  describe('5.1 SVG File Size & Layers', () => {
    it('should keep component and SVG definition under 60 KB', () => {
      const sizeKb = Buffer.byteLength(sceneSource, 'utf8') / 1024;
      assert.ok(sizeKb < 60, `SceneBackground source (${sizeKb.toFixed(2)} KB) must be under 60 KB`);
    });

    it('should contain all required SVG visual layers', () => {
      // 1. Sky
      assert.match(sceneSource, /linearGradient id=\{`skyGrad-\$\{activeVariant\}`\}/, 'Layer 1: Sky gradient missing');
      // 2. Celestial Sun / Moon
      assert.match(sceneSource, /fill="var\(--scene-sun\)"/, 'Layer 2: Sun / Moon celestial body missing');
      // 3. Stars in dark mode
      assert.match(sceneSource, /hidden dark:block/, 'Layer 3: Twinkling night stars missing');
      // 4. Far Ridges
      assert.match(sceneSource, /fill="var\(--scene-ridge-1\)"/, 'Layer 4: Far ridges missing');
      // 5. Pine Hills
      assert.match(sceneSource, /fill="var\(--scene-ridge-2\)"/, 'Layer 5: Middle pine hills missing');
      assert.match(sceneSource, /id="pine-tree"/, 'Layer 5: Pine tree symbol missing');
      // 6. Temple / Fort / Ghat silhouettes
      assert.match(sceneSource, /id="temple-shikhara"/, 'Layer 6: Temple shikhara silhouette missing');
      assert.match(sceneSource, /id="fort-bastion"/, 'Layer 6: Fort bastion & battlements silhouette missing');
      assert.match(sceneSource, /id="ghat-steps"/, 'Layer 6: River ghat steps silhouette missing');
      // 7. River
      assert.match(sceneSource, /linearGradient id=\{`waterGrad-\$\{activeVariant\}`\}/, 'Layer 7: River waterway missing');
      // 8. Foreground road & Bus & Lamps
      assert.match(sceneSource, /id="travel-bus"/, 'Layer 8: Travel bus symbol missing');
      assert.match(sceneSource, /id="roadside-lamp"/, 'Layer 8: Roadside lamp symbol missing');
      assert.match(sceneSource, /stroke="var\(--scene-road\)"/, 'Layer 8: Foreground road curve missing');
    });
  });

  describe('5.2 Variants Support (hero, planner, itinerary, explore, footer, empty)', () => {
    it('should support all specified scene variants in TypeScript contract', () => {
      const expectedVariants = ['hero', 'planner', 'itinerary', 'explore', 'footer', 'empty'];
      for (const v of expectedVariants) {
        assert.ok(
          sceneSource.includes(`'${v}'`),
          `Variant '${v}' must be defined in SceneVariant union`
        );
      }
    });

    it('should dynamically adapt planner steps (sunrise, midday, sunset)', () => {
      // Sunrise (step 1)
      assert.match(sceneSource, /step <= 1[\s\S]*?cx: 720, cy: 155/, 'Sunrise sun coordinates missing');
      assert.match(sceneSource, /#FFF7ED[\s\S]*?#FED7AA/, 'Sunrise sky gradient stops missing');
      // Midday (step 3)
      assert.match(sceneSource, /step === 3[\s\S]*?cx: 800, cy: 65/, 'Midday sun coordinates missing');
      assert.match(sceneSource, /#F0FDFA[\s\S]*?#CCFBF1/, 'Midday sky gradient stops missing');
      // Sunset (step 5)
      assert.match(sceneSource, /step >= 5[\s\S]*?cx: 890, cy: 155/, 'Sunset sun coordinates missing');
      assert.match(sceneSource, /#FDF2E9[\s\S]*?#FB923C/, 'Sunset sky gradient stops missing');
    });

    it('should tint itinerary header per plan type (Classic teal, Budget amber, Comfort indigo)', () => {
      // Classic teal
      assert.match(sceneSource, /planType === 'recommended'[\s\S]*?'--scene-bus': '#0B6E66'/, 'Classic teal tint missing');
      // Budget amber
      assert.match(sceneSource, /planType === 'budgetSmart'[\s\S]*?'--scene-bus': '#D97706'/, 'Budget amber tint missing');
      // Comfort indigo
      assert.match(sceneSource, /planType === 'comfortExperience'[\s\S]*?'--scene-bus': '#6366F1'/, 'Comfort indigo tint missing');
    });
  });

  describe('5.3 CSS Tokens & 400ms Day/Night Crossfade', () => {
    it('should declare all --scene-* tokens in :root and .dark', () => {
      const requiredTokens = [
        '--scene-sky-top',
        '--scene-sky-bottom',
        '--scene-sun',
        '--scene-mist',
        '--scene-ridge-1',
        '--scene-ridge-2',
        '--scene-ridge-3',
        '--scene-ridge-4',
        '--scene-road',
        '--scene-glow',
        '--scene-bus',
        '--scene-bus-stripe',
        '--scene-lamp',
        '--scene-headlight'
      ];

      for (const token of requiredTokens) {
        assert.ok(cssSource.includes(token), `CSS token ${token} must be defined in index.css`);
      }
    });

    it('should define ~400ms transition for day/night crossfade', () => {
      assert.match(
        cssSource,
        /\.scene-transition[\s\S]*?transition:\s*fill\s+400ms/,
        '.scene-transition must specify 400ms fill transition'
      );
      assert.match(
        cssSource,
        /\.scene-transition[\s\S]*?stop-color\s+400ms/,
        '.scene-transition must specify 400ms stop-color transition for gradients'
      );
    });
  });

  describe('5.4 Motion Controls & Performance Optimization', () => {
    it('should use IntersectionObserver to pause when off-screen', () => {
      assert.match(sceneSource, /IntersectionObserver/, 'Must use IntersectionObserver');
      assert.match(sceneSource, /setIsInView\(entry\.isIntersecting\)/, 'Must update isInView state');
    });

    it('should pause when browser tab is inactive', () => {
      assert.match(sceneSource, /visibilitychange/, 'Must listen to visibilitychange event');
      assert.match(sceneSource, /document\.visibilityState === 'visible'/, 'Must check document.visibilityState');
    });

    it('should respect prefers-reduced-motion', () => {
      assert.match(sceneSource, /useReducedMotion\(\)/, 'Must use useReducedMotion hook');
      assert.match(sceneSource, /shouldAnimate\s*=\s*!prefersReducedMotion/, 'Must guard animation with prefersReducedMotion');
    });

    it('should animate strictly transform and opacity properties (never width/height)', () => {
      // Find all animate blocks in Framer Motion
      const animateMatches = sceneSource.match(/animate=\{\{[\s\S]*?\}\}/g) || [];
      assert.ok(animateMatches.length >= 3, 'Must have animations for bus, clouds, and stars');
      for (const anim of animateMatches) {
        assert.doesNotMatch(anim, /\b(width|height|top|left|margin|padding):\s*\[/, 'Must not animate layout reflow properties');
        assert.match(anim, /\b(x|y|opacity|scale):\s*\[/, 'Must animate via transform (x/y/scale) or opacity');
      }
    });
  });

  describe('5.5 Readability & Contrast Verification (>= 4.5:1 WCAG AA / >= 7:1 AAA)', () => {
    it('should provide gradient scrim for high readability over scene', () => {
      assert.match(sceneSource, /bg-gradient-to-t from-\[rgb\(var\(--bg\)\)\]/, 'Must include gradient scrim over scene base');
    });

    it('should achieve >= 4.5:1 text contrast in light theme (#0E1B18 on #F6F8F7)', () => {
      const textRgb = hexToRgb('0E1B18'); // --text light
      const bgRgb = hexToRgb('F6F8F7');   // --bg light
      const lText = getLuminance(...textRgb);
      const lBg = getLuminance(...bgRgb);
      const ratio = getContrastRatio(lText, lBg);
      assert.ok(ratio >= 4.5, `Light theme contrast ${ratio.toFixed(2)}:1 must be >= 4.5:1`);
      assert.ok(ratio >= 7.0, `Light theme contrast ${ratio.toFixed(2)}:1 exceeds WCAG AAA (7:1)`);
    });

    it('should achieve >= 4.5:1 text contrast in dark theme (#EAF4F1 on #09120F)', () => {
      const textRgb = hexToRgb('EAF4F1'); // --text dark
      const bgRgb = hexToRgb('09120F');   // --bg dark
      const lText = getLuminance(...textRgb);
      const lBg = getLuminance(...bgRgb);
      const ratio = getContrastRatio(lText, lBg);
      assert.ok(ratio >= 4.5, `Dark theme contrast ${ratio.toFixed(2)}:1 must be >= 4.5:1`);
      assert.ok(ratio >= 7.0, `Dark theme contrast ${ratio.toFixed(2)}:1 exceeds WCAG AAA (7:1)`);
    });
  });
});
