import React, { useState } from 'react';

export const Selection: React.FC = () => {
  const [selectedDemo, setSelectedDemo] = useState(false);

  return (
    <section className="ob-step" data-testid="step-selection">
      <div className="ob-copy">
        <h1 className="ob-title">Select a sentence. Get help right there.</h1>
        <p className="ob-lede">
          Highlight any text on any page and a small bar appears next to it. Explain it, summarize it or ask a follow-up, without leaving what you were reading.
        </p>
        <p className="ob-note">Try it on the paragraph here.</p>
      </div>
      <div className="ob-stage">
        <article className="ob-article">
          <h2>How plants make food</h2>
          <p onMouseUp={() => setSelectedDemo(true)}>
            Inside every leaf, tiny structures catch sunlight.{' '}
            <span className="ob-article-hit">
              Photosynthesis converts light, water and carbon dioxide into glucose and oxygen
            </span>
            , which is why a plant in a dark room slowly stops growing.
          </p>
          {selectedDemo && (
            <div className="ob-popover" data-testid="demo-inline-popover">
              <button type="button" className="rv-btn rv-btn--primary">Explain simply</button>
              <button type="button" className="rv-btn">Summarize</button>
            </div>
          )}
        </article>
      </div>
    </section>
  );
};
