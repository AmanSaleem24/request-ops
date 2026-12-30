"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Language, ServiceType } from "@/generated/prisma/enums";
import {
  publicRequestSchema,
  todayInIndia,
  type PublicRequestData,
  type PublicRequestInput,
} from "@/lib/request-validation";
import styles from "./request.module.css";

const serviceOptions = [
  { value: ServiceType.PLUMBING, label: "Plumbing" },
  { value: ServiceType.ELECTRICAL, label: "Electrical" },
  { value: ServiceType.CLEANING, label: "Cleaning" },
  { value: ServiceType.AC_REPAIR, label: "AC repair" },
];

const languageOptions = [
  { value: Language.ENGLISH, label: "English" },
  { value: Language.HINDI, label: "हिंदी (Hindi)" },
];

const formFields = [
  "name",
  "phone",
  "serviceType",
  "city",
  "area",
  "preferredDate",
  "language",
  "notes",
] as const;

type ApiError = {
  error?: { message?: string; fields?: Record<string, string> };
};

export default function RequestForm() {
  const [requestId, setRequestId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [minDate, setMinDate] = useState<string>();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PublicRequestInput, unknown, PublicRequestData>({
    resolver: zodResolver(publicRequestSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      phone: "",
      city: "",
      area: "",
      preferredDate: "",
      notes: "",
    },
  });

  async function onSubmit(values: PublicRequestData) {
    setSubmitError(null);
    try {
      const response = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result: ApiError & { requestId?: string } = await response.json();

      if (!response.ok) {
        for (const field of formFields) {
          const message = result.error?.fields?.[field];
          if (message) setError(field, { type: "server", message });
        }
        setSubmitError(
          result.error?.message ??
            "We could not save your request. Please try again.",
        );
        return;
      }

      if (!result.requestId)
        throw new Error("Missing request ID in server response");
      setRequestId(result.requestId);
    } catch {
      setSubmitError("We could not complete your request. Please try again.");
    }
  }

  function startAnotherRequest() {
    reset();
    setSubmitError(null);
    setRequestId(null);
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <div className={styles.brand} aria-label="Request Intake">
          <span className={styles.brandMark} aria-hidden="true">
            R
          </span>
          <span>REQUEST INTAKE</span>
        </div>

        {requestId ? (
          <section className={styles.successCard} aria-live="polite">
            <span className={styles.successIcon} aria-hidden="true">
              ✓
            </span>
            <p className={styles.eyebrow}>REQUEST RECEIVED</p>
            <h1>We&apos;ve got your request.</h1>
            <p className={styles.lead}>
              Our team will review the details and contact you soon.
            </p>
            <div className={styles.reference}>
              <span>Your request ID</span>
              <strong>{requestId}</strong>
            </div>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={startAnotherRequest}
            >
              Submit another request
            </button>
          </section>
        ) : (
          <div className={styles.layout}>
            <aside className={styles.intro}>
              <p className={styles.eyebrow}>SERVICE REQUEST</p>
              <h1>Tell us what needs attention.</h1>
              <p>
                Share a few details, and our operations team will help find the
                right provider for you.
              </p>
              <div className={styles.introNote}>
                <span className={styles.noteDot} aria-hidden="true" />
                No account needed. We&apos;ll follow up by phone.
              </div>
            </aside>

            <section className={styles.formCard} aria-labelledby="form-heading">
              <div className={styles.formHeading}>
                <div>
                  <p className={styles.eyebrow}>GET STARTED</p>
                  <h2 id="form-heading">Your request details</h2>
                </div>
                <span>Fields marked * are required</span>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} noValidate>
                <fieldset disabled={isSubmitting} className={styles.fieldset}>
                  <div className={styles.grid}>
                    <div className={styles.field}>
                      <label htmlFor="request-name">Full name *</label>
                      <input
                        id="request-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Your full name"
                        required
                        aria-invalid={!!errors.name}
                        aria-describedby={
                          errors.name ? "name-error" : undefined
                        }
                        {...register("name")}
                      />
                      {errors.name && (
                        <p id="name-error" className={styles.fieldError}>
                          {errors.name.message}
                        </p>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="request-phone">Phone number *</label>
                      <input
                        id="request-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="+91 98765 43210"
                        required
                        aria-invalid={!!errors.phone}
                        aria-describedby={
                          errors.phone ? "phone-error" : "phone-hint"
                        }
                        {...register("phone")}
                      />
                      {errors.phone ? (
                        <p id="phone-error" className={styles.fieldError}>
                          {errors.phone.message}
                        </p>
                      ) : (
                        <p id="phone-hint" className={styles.fieldHint}>
                          Indian mobile number
                        </p>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="request-service">Service needed *</label>
                      <select
                        id="request-service"
                        defaultValue=""
                        required
                        aria-invalid={!!errors.serviceType}
                        aria-describedby={
                          errors.serviceType ? "service-error" : undefined
                        }
                        {...register("serviceType")}
                      >
                        <option value="" disabled>
                          Select a service
                        </option>
                        {serviceOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      {errors.serviceType && (
                        <p id="service-error" className={styles.fieldError}>
                          {errors.serviceType.message}
                        </p>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="request-date">Preferred date *</label>
                      <input
                        id="request-date"
                        type="date"
                        min={minDate}
                        required
                        aria-invalid={!!errors.preferredDate}
                        aria-describedby={
                          errors.preferredDate ? "date-error" : undefined
                        }
                        {...register("preferredDate")}
                        onFocus={() => setMinDate(todayInIndia())}
                      />
                      {errors.preferredDate && (
                        <p id="date-error" className={styles.fieldError}>
                          {errors.preferredDate.message}
                        </p>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="request-city">City *</label>
                      <input
                        id="request-city"
                        type="text"
                        autoComplete="address-level2"
                        placeholder="e.g. Mumbai"
                        required
                        aria-invalid={!!errors.city}
                        aria-describedby={
                          errors.city ? "city-error" : undefined
                        }
                        {...register("city")}
                      />
                      {errors.city && (
                        <p id="city-error" className={styles.fieldError}>
                          {errors.city.message}
                        </p>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="request-area">Area *</label>
                      <input
                        id="request-area"
                        type="text"
                        autoComplete="address-level3"
                        placeholder="e.g. Andheri West"
                        required
                        aria-invalid={!!errors.area}
                        aria-describedby={
                          errors.area ? "area-error" : undefined
                        }
                        {...register("area")}
                      />
                      {errors.area && (
                        <p id="area-error" className={styles.fieldError}>
                          {errors.area.message}
                        </p>
                      )}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor="request-language">
                        Preferred language *
                      </label>
                      <select
                        id="request-language"
                        defaultValue=""
                        required
                        aria-invalid={!!errors.language}
                        aria-describedby={
                          errors.language ? "language-error" : undefined
                        }
                        {...register("language")}
                      >
                        <option value="" disabled>
                          Select a language
                        </option>
                        {languageOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      {errors.language && (
                        <p id="language-error" className={styles.fieldError}>
                          {errors.language.message}
                        </p>
                      )}
                    </div>

                    <div className={`${styles.field} ${styles.fullWidth}`}>
                      <label htmlFor="request-notes">
                        Additional notes <span>(optional)</span>
                      </label>
                      <textarea
                        id="request-notes"
                        rows={4}
                        placeholder="Anything else we should know?"
                        aria-invalid={!!errors.notes}
                        aria-describedby={
                          errors.notes ? "notes-error" : undefined
                        }
                        {...register("notes")}
                      />
                      {errors.notes && (
                        <p id="notes-error" className={styles.fieldError}>
                          {errors.notes.message}
                        </p>
                      )}
                    </div>
                  </div>
                </fieldset>

                {submitError && (
                  <p className={styles.submitError} role="alert">
                    {submitError}
                  </p>
                )}
                <div className={styles.formFooter}>
                  <p>
                    We&apos;ll use these details only to handle your request.
                  </p>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={styles.submitButton}
                  >
                    {isSubmitting ? "Submitting…" : "Submit request"}
                    {!isSubmitting && <span aria-hidden="true">→</span>}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
