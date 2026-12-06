import React, { useState, useEffect } from 'react';
import { StepIndicator } from './components/StepIndicator';
import { NextButton } from './components/NextButton';
import { SkipButton } from './components/SkipButton';
import { BackButton } from './components/BackButton';
import { RovaiLogo } from '../sidecar/components/RovaiLogo';
import { Welcome } from './steps/Welcome';
import { Permissions } from './steps/Permissions';
import { Provider } from './steps/Provider';
import { Selection } from './steps/Selection';
import { Sidecar } from './steps/Sidecar';
import { Voice } from './steps/Voice';
import { Done } from './steps/Done';
import { completeOnboarding, skipOnboarding } from '../shared/onboarding/state';
import { analytics as tracker } from '../shared/analytics';
import { EVENTS } from '../shared/analytics/events';

export const App: React.FC = () => {
  const [currentStep, setCurrentStep] = useState(0);

  const steps = [
    { title: 'Welcome', component: <Welcome /> },
    { title: 'Permissions', component: <Permissions /> },
    { title: 'AI Provider', component: <Provider /> },
    { title: 'Text Selection', component: <Selection /> },
    { title: 'Sidecar', component: <Sidecar /> },
    { title: 'Voice', component: <Voice /> },
    { title: 'Done', component: <Done /> },
  ];

  useEffect(() => {
    tracker.track(EVENTS.ONBOARDING_STARTED);
  }, []);

  useEffect(() => {
    tracker.track(EVENTS.ONBOARDING_STEP_VIEWED, { step: currentStep, title: steps[currentStep].title });
  }, [currentStep]);

  const handleNext = async () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep((s) => s + 1);
    } else {
      await completeOnboarding();
      tracker.track(EVENTS.ONBOARDING_COMPLETED);
      if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
        await chrome.tabs.create({ url: chrome.runtime.getURL('src/ntp/index.html') });
        const current = await chrome.tabs.getCurrent();
        if (current?.id) await chrome.tabs.remove(current.id);
      }
    }
  };

  const handleSkip = async () => {
    await skipOnboarding(currentStep);
    tracker.track(EVENTS.ONBOARDING_SKIPPED, { step: currentStep });
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      await chrome.tabs.create({ url: chrome.runtime.getURL('src/ntp/index.html') });
      const current = await chrome.tabs.getCurrent();
      if (current?.id) await chrome.tabs.remove(current.id);
    }
  };

  const isLastStep = currentStep === steps.length - 1;

  return (
    <div className="ob" data-testid="onboarding-container">
      <header className="ob-top">
        <div className="ob-brand">
          <RovaiLogo size={34} animated />
          <span>ROVAI</span>
        </div>
        <StepIndicator
          total={steps.length}
          current={currentStep}
          titles={steps.map((s) => s.title)}
          onJump={(step) => setCurrentStep(step)}
        />
        <div className="ob-top-end">{!isLastStep && <SkipButton onClick={handleSkip} />}</div>
      </header>

      <main className="ob-main" key={currentStep}>
        {steps[currentStep].component}
      </main>

      {!isLastStep && (
        <footer className="ob-foot">
          {currentStep > 0 ? <BackButton onClick={() => setCurrentStep((s) => s - 1)} /> : <span />}
          <NextButton onClick={handleNext} label={currentStep === 0 ? 'Get started' : 'Continue'} />
        </footer>
      )}
    </div>
  );
};
