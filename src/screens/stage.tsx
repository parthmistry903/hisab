import '../styles/stage.css';
import { REPO, useOwn } from '../device/local.ts';

/** On a laptop: the app in a phone, one sentence, three ways to go on. The phone is this same page once more, in a frame. */
export const Stage = () => (
  <main class="stage">
    <div class="phone">
      <iframe src={`${location.pathname}?try`} title="Hisab with invented money" />
      <i class="island" />
    </div>
    <div class="stage-words">
      <img src="/icons/mark.svg" alt="Hisab" width={64} height={64} />
      <h1>Know what is safe to spend today.</h1>
      <p>A free money app with every feature open. No subscription, no ads, no sign-up. Open it and start. What you type stays on your device.</p>
      <div class="stage-acts">
        <button type="button" class="act" onClick={useOwn}>
          Use it
        </button>
        <a class="act soft" href={`${REPO}#set-up-your-own`}>
          Own it
        </a>
        <a class="act soft" href={REPO}>
          Code
        </a>
      </div>
    </div>
  </main>
);
