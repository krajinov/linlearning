import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  OnboardingStep1Schema,
  OnboardingStep2Schema,
  OnboardingStep3Schema,
  type OnboardingData,
  type OnboardingStep1,
  type OnboardingStep2,
  type OnboardingStep3,
} from "../lib/onboarding-schema";
import { Button } from "./ui/button";
import { Label } from "./ui/label";
import { ChevronLeft, ChevronRight, CheckCircle } from "lucide-react";
import { Step1Fields, Step2Fields, Step3Fields } from "./onboarding";

interface OnboardingFlowProps {
  onComplete?: (data: OnboardingData) => void;
  onCancel?: () => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  onComplete,
  onCancel,
}) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  // Form for step 1
  const step1Form = useForm<OnboardingStep1>({
    resolver: zodResolver(OnboardingStep1Schema),
    mode: "onChange",
  });

  // Form for step 2
  const step2Form = useForm<OnboardingStep2>({
    resolver: zodResolver(OnboardingStep2Schema),
    mode: "onChange",
  });

  // Form for step 3
  const step3Form = useForm<OnboardingStep3>({
    resolver: zodResolver(OnboardingStep3Schema),
    mode: "onChange",
    defaultValues: {
      consent_marketing: false,
      consent_privacy: false,
    },
  });

  const [step1Data, setStep1Data] = useState<OnboardingStep1 | null>(null);
  const [step2Data, setStep2Data] = useState<OnboardingStep2 | null>(null);

  const handleStep1Submit = async (data: OnboardingStep1) => {
    setStep1Data(data);
    setCompletedSteps((prev) => new Set([...prev, 1]));
    setCurrentStep(2);
  };

  const handleStep2Submit = async (data: OnboardingStep2) => {
    setStep2Data(data);
    setCompletedSteps((prev) => new Set([...prev, 2]));
    setCurrentStep(3);
  };

  const handleStep3Submit = async (data: OnboardingStep3) => {
    setCompletedSteps((prev) => new Set([...prev, 3]));

    // Complete the onboarding
    const completeData: OnboardingData = {
      step1: step1Data!,
      step2: step2Data!,
      step3: data,
      consent_marketing: data.consent_marketing,
      consent_privacy: data.consent_privacy,
      user_agent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      submitted_at: new Date(),
    };

    onComplete?.(completeData);
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const isStep1Valid = step1Form.formState.isValid;
  const isStep2Valid = step2Form.formState.isValid;
  const isStep3Valid = step3Form.formState.isValid;

  const renderStepIndicator = () => (
    <div className="flex items-center justify-center mb-8">
      <div className="flex items-center space-x-4">
        {[1, 2, 3].map((step) => (
          <div key={step} className="flex items-center">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border-2 font-semibold text-sm ${
                step === currentStep
                  ? "bg-blue-600 text-white border-blue-600"
                  : completedSteps.has(step)
                  ? "bg-green-600 text-white border-green-600"
                  : "bg-gray-100 text-gray-400 border-gray-300"
              }`}
            >
              {completedSteps.has(step) ? (
                <CheckCircle className="w-5 h-5" />
              ) : (
                step
              )}
            </div>
            {step < 3 && (
              <div
                className={`w-16 h-0.5 mx-2 ${
                  completedSteps.has(step) ? "bg-green-600" : "bg-gray-300"
                }`}
              />
            )}
          </div>
        ))}
      </div>
      <div className="ml-4 text-sm text-gray-600">Step {currentStep} of 3</div>
    </div>
  );

  const renderStep1 = () => <Step1Fields form={step1Form} />;

  const renderStep2 = () => <Step2Fields form={step2Form} />;

  const renderStep3 = () => <Step3Fields form={step3Form} />;

  const renderCurrentStep = () => {
    switch (currentStep) {
      case 1:
        return renderStep1();
      case 2:
        return renderStep2();
      case 3:
        return renderStep3();
      default:
        return null;
    }
  };

  const getCurrentForm = () => {
    switch (currentStep) {
      case 1:
        return step1Form;
      case 2:
        return step2Form;
      case 3:
        return step3Form;
      default:
        return step1Form;
    }
  };

  const getCurrentValidation = () => {
    switch (currentStep) {
      case 1:
        return isStep1Valid;
      case 2:
        return isStep2Valid;
      case 3:
        return isStep3Valid;
      default:
        return false;
    }
  };

  const handleNext = () => {
    const currentForm = getCurrentForm();

    switch (currentStep) {
      case 1:
        (currentForm.handleSubmit as (fn: (data: OnboardingStep1) => Promise<void>) => () => void)(handleStep1Submit)();
        break;
      case 2:
        (currentForm.handleSubmit as (fn: (data: OnboardingStep2) => Promise<void>) => () => void)(handleStep2Submit)();
        break;
      case 3:
        (currentForm.handleSubmit as (fn: (data: OnboardingStep3) => Promise<void>) => () => void)(handleStep3Submit)();
        break;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="bg-white rounded-lg shadow-lg p-8">
          {renderStepIndicator()}

          <form className="space-y-8">
            {renderCurrentStep()}

            {currentStep === 3 && (
              <div className="space-y-4 rounded-md border border-gray-200 bg-gray-50 p-4">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Consent & Privacy</h3>
                  <p className="mt-1 text-sm text-gray-500">Please review and accept our terms before proceeding.</p>
                </div>
                <div className="flex items-start gap-3">
                  <input
                    id="consent_marketing"
                    type="checkbox"
                    {...step3Form.register("consent_marketing")}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                    aria-invalid={!!step3Form.formState.errors.consent_marketing}
                  />
                  <Label htmlFor="consent_marketing" className="cursor-pointer text-sm font-medium text-gray-700">
                    I agree to receive marketing emails (optional)
                  </Label>
                </div>
                <div className="flex items-start gap-3">
                  <input
                    id="consent_privacy"
                    type="checkbox"
                    {...step3Form.register("consent_privacy")}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500 focus:ring-offset-0"
                    aria-invalid={!!step3Form.formState.errors.consent_privacy}
                  />
                  <Label htmlFor="consent_privacy" className="cursor-pointer text-sm font-medium text-gray-700">
                    I have read the privacy policy
                  </Label>
                </div>
                {step3Form.formState.errors.consent_privacy && (
                  <p className="text-sm text-red-600" role="alert">
                    {step3Form.formState.errors.consent_privacy.message}
                  </p>
                )}
              </div>
            )}

            <div className="flex justify-between pt-6">
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={currentStep === 1}
                className="flex items-center space-x-2"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </Button>

              <div className="flex space-x-3">
                {onCancel && (
                  <Button type="button" variant="ghost" onClick={onCancel}>
                    Cancel
                  </Button>
                )}

                <Button
                  type="button"
                  onClick={handleNext}
                  disabled={!getCurrentValidation()}
                  className="flex items-center space-x-2"
                >
                  {currentStep === 3 ? "Complete" : "Next"}
                  {currentStep !== 3 && <ChevronRight className="w-4 h-4" />}
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
