import React from 'react';

/** A drawn miniature of the product: a page with a highlighted sentence, and the side panel answering about it. */
const Preview: React.FC = () => (
  <div className="ob-preview" aria-hidden="true">
    <div className="ob-preview-page">
      <i className="l w60" /><i className="l w90" /><i className="l w75" />
      <p className="ob-preview-quote">
        <mark>Photosynthesis converts light into chemical energy</mark> stored as glucose.
      </p>
      <i className="l w85" /><i className="l w50" /><i className="l w70" /><i className="l w90" /><i className="l w60" /><i className="l w75" />
    </div>
    <div className="ob-preview-panel">
      <div className="ob-bubble ob-bubble--user">Explain this simply</div>
      <div className="ob-bubble">Plants catch sunlight and use it to build sugar — their food. Light in, sugar out.</div>
      <div className="ob-bubble-line"><i /><i /><i /></div>
    </div>
  </div>
);

export const Welcome: React.FC = () => (
  <section className="ob-step" data-testid="step-welcome">
    <div className="ob-copy">
      <h1 className="ob-title">Read, ask and act on any page.</h1>
      <p className="ob-lede">
        ROVAI sits beside the page you are on. Select a sentence to have it explained, ask about the whole article, or let it click through a task for you.
      </p>
      <p className="ob-note">Setup takes about a minute. You bring the AI model.</p>
    </div>
    <div className="ob-stage ob-stage--flush">
      <Preview />
    </div>
  </section>
);
