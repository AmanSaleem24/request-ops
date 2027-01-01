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
import styles from "@/components/prototype.module.css";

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
        if (response.status === 429) {
          setSubmitError("Too many requests have been submitted. Please try again in a few minutes.");
          return;
        }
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

  return <main id="main" className={styles["intake-layout"]}>
    <aside className={styles["intake-aside"]}><div className={styles["intake-aside-copy"]}><p className={styles.eyebrow}><span /> SERVICE INTAKE</p><h2>Help starts<br /> here.</h2><p>Once you submit your request, our team will review it and get in touch to confirm the details.</p></div><div className={styles["intake-art"]} aria-hidden="true"><div className={`${styles.orbit} ${styles["orbit-outer"]}`} /><div className={`${styles.orbit} ${styles["orbit-inner"]}`} /><div className={styles["orbit-node"]} /><div className={`${styles["art-card"]} ${styles["art-card-back"]}`} /><div className={styles["art-card"]}><div className={styles["art-check"]}>✓</div><i /><i /><i /></div></div></aside>
    <section className={`${styles["intake-form"]} ${styles.panel}`} aria-labelledby="intake-heading">{requestId ? <div className={styles.success} aria-live="polite"><span className={styles["success-mark"]} aria-hidden="true">✓</span><h1 id="intake-heading">Request submitted</h1><p className={styles.intro}>Our team will contact you soon. Keep this request ID for reference.</p><p className={styles["request-reference"]}><span>Request ID</span><strong>{requestId}</strong></p><button type="button" className={`${styles.button} ${styles.primary}`} onClick={startAnotherRequest}>Submit another request</button></div> : <><h1 id="intake-heading">Request a service</h1><p className={styles.intro}>Fields marked * are required.</p><form onSubmit={handleSubmit(onSubmit)} noValidate aria-busy={isSubmitting}>
    <fieldset disabled={isSubmitting}><legend className={styles["sr-only"]}>Contact details</legend><div className={styles["form-grid"]}>
      <label className={styles.field} htmlFor="request-name">Full name *<input id="request-name" type="text" autoComplete="name" placeholder="Your full name" required aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined} {...register("name")} />{errors.name && <span id="name-error" className={styles["field-error"]} role="alert">{errors.name.message}</span>}</label>
      <label className={styles.field} htmlFor="request-phone">Phone number *<input id="request-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" required aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "phone-error" : "phone-hint"} {...register("phone")} />{errors.phone ? <span id="phone-error" className={styles["field-error"]} role="alert">{errors.phone.message}</span> : <span id="phone-hint" className={styles["field-hint"]}>Indian mobile number</span>}</label>
    </div></fieldset><fieldset disabled={isSubmitting}><legend className={styles["sr-only"]}>Service details</legend><div className={styles["form-grid"]}>
      <label className={styles.field} htmlFor="request-service">Service needed *<select id="request-service" defaultValue="" required aria-invalid={!!errors.serviceType} aria-describedby={errors.serviceType ? "service-error" : undefined} {...register("serviceType")}><option value="" disabled>Select a service</option>{serviceOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{errors.serviceType && <span id="service-error" className={styles["field-error"]} role="alert">{errors.serviceType.message}</span>}</label>
      <label className={styles.field} htmlFor="request-date">Preferred date *<input id="request-date" type="date" min={minDate} required aria-invalid={!!errors.preferredDate} aria-describedby={errors.preferredDate ? "date-error" : undefined} {...register("preferredDate")} onFocus={() => setMinDate(todayInIndia())} />{errors.preferredDate && <span id="date-error" className={styles["field-error"]} role="alert">{errors.preferredDate.message}</span>}</label>
      <label className={styles.field} htmlFor="request-city">City *<input id="request-city" type="text" autoComplete="address-level2" placeholder="e.g. Mumbai" required aria-invalid={!!errors.city} aria-describedby={errors.city ? "city-error" : undefined} {...register("city")} />{errors.city && <span id="city-error" className={styles["field-error"]} role="alert">{errors.city.message}</span>}</label>
      <label className={styles.field} htmlFor="request-area">Area *<input id="request-area" type="text" autoComplete="address-level3" placeholder="e.g. Andheri West" required aria-invalid={!!errors.area} aria-describedby={errors.area ? "area-error" : undefined} {...register("area")} />{errors.area && <span id="area-error" className={styles["field-error"]} role="alert">{errors.area.message}</span>}</label>
      <label className={styles.field} htmlFor="request-language">Preferred language *<select id="request-language" defaultValue="" required aria-invalid={!!errors.language} aria-describedby={errors.language ? "language-error" : undefined} {...register("language")}><option value="" disabled>Select a language</option>{languageOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{errors.language && <span id="language-error" className={styles["field-error"]} role="alert">{errors.language.message}</span>}</label>
      <label className={`${styles.field} ${styles.full}`} htmlFor="request-notes">Additional notes <span className={styles.optional}>(optional)</span><textarea id="request-notes" rows={3} placeholder="Anything else we should know?" aria-invalid={!!errors.notes} aria-describedby={errors.notes ? "notes-error" : undefined} {...register("notes")} />{errors.notes && <span id="notes-error" className={styles["field-error"]} role="alert">{errors.notes.message}</span>}</label>
    </div></fieldset>{submitError && <p role="alert" className={styles["submit-error"]}>{submitError}</p>}<button type="submit" disabled={isSubmitting} className={`${styles.button} ${styles.primary} ${styles["submit-request"]}`}>{isSubmitting ? "Submitting…" : "Submit request"}</button></form></>}</section>
  </main>;
}
