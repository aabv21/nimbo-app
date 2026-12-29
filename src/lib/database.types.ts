
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "agent_notes": {
                  Row: {
                    "created_at": string,"id": string,"text": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"text": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"text"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"care_access_log": {
                  Row: {
                    "contact_id": string,"user_id": string,"viewed_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_id": string,"user_id": string,"viewed_on": string
                  }
                  Update: {
                    "contact_id"?: string,"user_id"?: string,"viewed_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_access_log_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "care_contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"care_contacts": {
                  Row: {
                    "accepted_at": string | null,"code_expires_at": string,"code_hash": string | null,"ended_at": string | null,"id": string,"invited_at": string,"last_viewed_at": string | null,"member_consent_version": string | null,"member_id": string | null,"member_locale": Database["public"]['Enums']["app_language"] | null,"owner_consent_version": string,"owner_label": string,"owner_locale": Database["public"]['Enums']["app_language"],"role": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"code_expires_at": string,"code_hash"?: string | null,"ended_at"?: string | null,"id"?: string,"invited_at"?: string,"last_viewed_at"?: string | null,"member_consent_version"?: string | null,"member_id"?: string | null,"member_locale"?: Database["public"]['Enums']["app_language"] | null,"owner_consent_version": string,"owner_label": string,"owner_locale": Database["public"]['Enums']["app_language"],"role"?: string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"code_expires_at"?: string,"code_hash"?: string | null,"ended_at"?: string | null,"id"?: string,"invited_at"?: string,"last_viewed_at"?: string | null,"member_consent_version"?: string | null,"member_id"?: string | null,"member_locale"?: Database["public"]['Enums']["app_language"] | null,"owner_consent_version"?: string,"owner_label"?: string,"owner_locale"?: Database["public"]['Enums']["app_language"],"role"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"care_days": {
                  Row: {
                    "ate": string | null,"author_contact_id": string | null,"author_label": string,"drank": string | null,"fell": boolean | null,"hit_head": boolean | null,"local_date": string,"pain": boolean | null,"sleep": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ate"?: string | null,"author_contact_id"?: string | null,"author_label": string,"drank"?: string | null,"fell"?: boolean | null,"hit_head"?: boolean | null,"local_date": string,"pain"?: boolean | null,"sleep"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "ate"?: string | null,"author_contact_id"?: string | null,"author_label"?: string,"drank"?: string | null,"fell"?: boolean | null,"hit_head"?: boolean | null,"local_date"?: string,"pain"?: boolean | null,"sleep"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_days_author_contact_id_fkey"
      columns: ["author_contact_id"]
isOneToOne: false
      referencedRelation: "care_contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"care_doses": {
                  Row: {
                    "author_contact_id": string | null,"author_label": string,"day_part": string,"local_date": string,"medication_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_contact_id"?: string | null,"author_label": string,"day_part": string,"local_date": string,"medication_id": string,"status": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "author_contact_id"?: string | null,"author_label"?: string,"day_part"?: string,"local_date"?: string,"medication_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_doses_author_contact_id_fkey"
      columns: ["author_contact_id"]
isOneToOne: false
      referencedRelation: "care_contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "care_doses_medication_id_fkey"
      columns: ["medication_id"]
isOneToOne: false
      referencedRelation: "care_medications"
      referencedColumns: ["id"]
    }
                  ]
                },"care_medications": {
                  Row: {
                    "author_contact_id": string | null,"author_label": string | null,"created_at": string,"dose_text": string | null,"id": string,"name": string,"retired_on": string | null,"since_month": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_contact_id"?: string | null,"author_label"?: string | null,"created_at"?: string,"dose_text"?: string | null,"id": string,"name": string,"retired_on"?: string | null,"since_month"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "author_contact_id"?: string | null,"author_label"?: string | null,"created_at"?: string,"dose_text"?: string | null,"id"?: string,"name"?: string,"retired_on"?: string | null,"since_month"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_medications_author_contact_id_fkey"
      columns: ["author_contact_id"]
isOneToOne: false
      referencedRelation: "care_contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"care_moments": {
                  Row: {
                    "author_contact_id": string | null,"author_label": string,"before": (string)[],"created_at": string,"day_part": string,"distress": number,"helped": (string)[],"id": string,"kinds": (string)[],"length": string | null,"local_date": string,"note": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_contact_id"?: string | null,"author_label": string,"before"?: (string)[],"created_at"?: string,"day_part": string,"distress": number,"helped"?: (string)[],"id": string,"kinds": (string)[],"length"?: string | null,"local_date": string,"note"?: string | null,"user_id": string
                  }
                  Update: {
                    "author_contact_id"?: string | null,"author_label"?: string,"before"?: (string)[],"created_at"?: string,"day_part"?: string,"distress"?: number,"helped"?: (string)[],"id"?: string,"kinds"?: (string)[],"length"?: string | null,"local_date"?: string,"note"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "care_moments_author_contact_id_fkey"
      columns: ["author_contact_id"]
isOneToOne: false
      referencedRelation: "care_contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"carer_checks": {
                  Row: {
                    "created_at": string,"health": number,"local_date": string,"overwhelmed": number,"own_time": number,"sleep": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"health": number,"local_date": string,"overwhelmed": number,"own_time": number,"sleep": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"health"?: number,"local_date"?: string,"overwhelmed"?: number,"own_time"?: number,"sleep"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"checkins": {
                  Row: {
                    "alcohol": boolean,"created_at": string,"extra_caffeine": boolean,"local_date": string,"low_water": boolean,"period_started": boolean,"screen_heavy": boolean,"skipped_meal": boolean,"sleep_band": Database["public"]['Enums']["sleep_band"] | null,"sleep_quality": Database["public"]['Enums']["sleep_quality"] | null,"stress": Database["public"]['Enums']["stress_level"] | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alcohol"?: boolean,"created_at"?: string,"extra_caffeine"?: boolean,"local_date": string,"low_water"?: boolean,"period_started"?: boolean,"screen_heavy"?: boolean,"skipped_meal"?: boolean,"sleep_band"?: Database["public"]['Enums']["sleep_band"] | null,"sleep_quality"?: Database["public"]['Enums']["sleep_quality"] | null,"stress"?: Database["public"]['Enums']["stress_level"] | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "alcohol"?: boolean,"created_at"?: string,"extra_caffeine"?: boolean,"local_date"?: string,"low_water"?: boolean,"period_started"?: boolean,"screen_heavy"?: boolean,"skipped_meal"?: boolean,"sleep_band"?: Database["public"]['Enums']["sleep_band"] | null,"sleep_quality"?: Database["public"]['Enums']["sleep_quality"] | null,"stress"?: Database["public"]['Enums']["stress_level"] | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"consent_events": {
                  Row: {
                    "created_at": string,"granted": boolean,"id": string,"kind": string,"locale": Database["public"]['Enums']["app_language"],"user_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted": boolean,"id"?: string,"kind": string,"locale": Database["public"]['Enums']["app_language"],"user_id": string,"version": string
                  }
                  Update: {
                    "created_at"?: string,"granted"?: boolean,"id"?: string,"kind"?: string,"locale"?: Database["public"]['Enums']["app_language"],"user_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consent_events_kind_version_fkey"
      columns: ["kind","version"]
isOneToOne: false
      referencedRelation: "consent_texts"
      referencedColumns: ["kind","version"]
    }
                  ]
                },"consent_texts": {
                  Row: {
                    "kind": string,"published_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "kind": string,"published_at": string,"version": string
                  }
                  Update: {
                    "kind"?: string,"published_at"?: string,"version"?: string
                  }
                  Relationships: [
                    
                  ]
                },"doses": {
                  Row: {
                    "created_at": string,"episode_id": string | null,"helped": boolean | null,"id": string,"medication_id": string,"taken_at": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"episode_id"?: string | null,"helped"?: boolean | null,"id": string,"medication_id": string,"taken_at": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"episode_id"?: string | null,"helped"?: boolean | null,"id"?: string,"medication_id"?: string,"taken_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "doses_episode_id_fkey"
      columns: ["episode_id"]
isOneToOne: false
      referencedRelation: "episodes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "doses_medication_id_fkey"
      columns: ["medication_id"]
isOneToOne: false
      referencedRelation: "medications"
      referencedColumns: ["id"]
    }
                  ]
                },"entitlements": {
                  Row: {
                    "created_at": string,"granted": boolean,"granted_note": string | null,"granted_until": string | null,"purchase_active": boolean,"purchase_expires_at": string | null,"purchase_source": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted"?: boolean,"granted_note"?: string | null,"granted_until"?: string | null,"purchase_active"?: boolean,"purchase_expires_at"?: string | null,"purchase_source"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"granted"?: boolean,"granted_note"?: string | null,"granted_until"?: string | null,"purchase_active"?: boolean,"purchase_expires_at"?: string | null,"purchase_source"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"episodes": {
                  Row: {
                    "condition": string,"created_at": string,"debriefed_at": string | null,"did_not_help": (string)[],"ended_at": string | null,"helped": (string)[],"id": string,"intensity": number | null,"notes": string | null,"pain_areas": (string)[],"reliefs": (string)[],"source": Database["public"]['Enums']["episode_source"],"started_at": string,"symptoms": (string)[],"triggers": (string)[],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "condition"?: string,"created_at"?: string,"debriefed_at"?: string | null,"did_not_help"?: (string)[],"ended_at"?: string | null,"helped"?: (string)[],"id": string,"intensity"?: number | null,"notes"?: string | null,"pain_areas"?: (string)[],"reliefs"?: (string)[],"source"?: Database["public"]['Enums']["episode_source"],"started_at": string,"symptoms"?: (string)[],"triggers"?: (string)[],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "condition"?: string,"created_at"?: string,"debriefed_at"?: string | null,"did_not_help"?: (string)[],"ended_at"?: string | null,"helped"?: (string)[],"id"?: string,"intensity"?: number | null,"notes"?: string | null,"pain_areas"?: (string)[],"reliefs"?: (string)[],"source"?: Database["public"]['Enums']["episode_source"],"started_at"?: string,"symptoms"?: (string)[],"triggers"?: (string)[],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"habit_days": {
                  Row: {
                    "activity_minutes": number,"alcohol": boolean,"created_at": string,"local_date": string,"mental": boolean,"smoked": boolean,"social": boolean,"updated_at": string,"user_id": string,"vigorous": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_minutes"?: number,"alcohol"?: boolean,"created_at"?: string,"local_date": string,"mental"?: boolean,"smoked"?: boolean,"social"?: boolean,"updated_at"?: string,"user_id": string,"vigorous"?: boolean
                  }
                  Update: {
                    "activity_minutes"?: number,"alcohol"?: boolean,"created_at"?: string,"local_date"?: string,"mental"?: boolean,"smoked"?: boolean,"social"?: boolean,"updated_at"?: string,"user_id"?: string,"vigorous"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"medications": {
                  Row: {
                    "archived_at": string | null,"class": Database["public"]['Enums']["medication_class"],"created_at": string,"dose_text": string | null,"form": Database["public"]['Enums']["medication_form"],"id": string,"kind": Database["public"]['Enums']["medication_kind"],"min_interval_minutes": number | null,"name": string,"schedule": Database["public"]['Enums']["medication_schedule"] | null,"schedule_anchor": string | null,"schedule_time": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"class": Database["public"]['Enums']["medication_class"],"created_at"?: string,"dose_text"?: string | null,"form"?: Database["public"]['Enums']["medication_form"],"id": string,"kind": Database["public"]['Enums']["medication_kind"],"min_interval_minutes"?: number | null,"name": string,"schedule"?: Database["public"]['Enums']["medication_schedule"] | null,"schedule_anchor"?: string | null,"schedule_time"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"class"?: Database["public"]['Enums']["medication_class"],"created_at"?: string,"dose_text"?: string | null,"form"?: Database["public"]['Enums']["medication_form"],"id"?: string,"kind"?: Database["public"]['Enums']["medication_kind"],"min_interval_minutes"?: number | null,"name"?: string,"schedule"?: Database["public"]['Enums']["medication_schedule"] | null,"schedule_anchor"?: string | null,"schedule_time"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "adult_confirmed_at": string | null,"ai_consent_answered_at": string | null,"ai_consent_at": string | null,"ai_consent_version": string | null,"ai_enabled": boolean,"boundary_accepted_at": string | null,"coarse_lat": number | null,"coarse_lon": number | null,"created_at": string,"family_history": NonNullable<Json>,"following": (string)[],"following_chosen_at": string | null,"known_triggers": (string)[],"language": Database["public"]['Enums']["app_language"] | null,"lock_screen_detail": boolean,"notify_daily_cap": number,"notify_end": string,"notify_start": string,"onboarding_completed_at": string | null,"priority": string | null,"reduce_motion": boolean,"shared_name": string | null,"terms_version": string | null,"theme": Database["public"]['Enums']["app_theme"],"timezone": string | null,"track_period": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adult_confirmed_at"?: string | null,"ai_consent_answered_at"?: string | null,"ai_consent_at"?: string | null,"ai_consent_version"?: string | null,"ai_enabled"?: boolean,"boundary_accepted_at"?: string | null,"coarse_lat"?: number | null,"coarse_lon"?: number | null,"created_at"?: string,"family_history"?: NonNullable<Json>,"following"?: (string)[],"following_chosen_at"?: string | null,"known_triggers"?: (string)[],"language"?: Database["public"]['Enums']["app_language"] | null,"lock_screen_detail"?: boolean,"notify_daily_cap"?: number,"notify_end"?: string,"notify_start"?: string,"onboarding_completed_at"?: string | null,"priority"?: string | null,"reduce_motion"?: boolean,"shared_name"?: string | null,"terms_version"?: string | null,"theme"?: Database["public"]['Enums']["app_theme"],"timezone"?: string | null,"track_period"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "adult_confirmed_at"?: string | null,"ai_consent_answered_at"?: string | null,"ai_consent_at"?: string | null,"ai_consent_version"?: string | null,"ai_enabled"?: boolean,"boundary_accepted_at"?: string | null,"coarse_lat"?: number | null,"coarse_lon"?: number | null,"created_at"?: string,"family_history"?: NonNullable<Json>,"following"?: (string)[],"following_chosen_at"?: string | null,"known_triggers"?: (string)[],"language"?: Database["public"]['Enums']["app_language"] | null,"lock_screen_detail"?: boolean,"notify_daily_cap"?: number,"notify_end"?: string,"notify_start"?: string,"onboarding_completed_at"?: string | null,"priority"?: string | null,"reduce_motion"?: boolean,"shared_name"?: string | null,"terms_version"?: string | null,"theme"?: Database["public"]['Enums']["app_theme"],"timezone"?: string | null,"track_period"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_claim_starts": {
                  Row: {
                    "id": number,"started_at": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"started_at"?: string,"token": string,"user_id": string
                  }
                  Update: {
                    "id"?: never,"started_at"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_claims": {
                  Row: {
                    "attempts": number,"code_hash": string,"created_at": string,"expires_at": string,"nonce_hash": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"created_at"?: string,"expires_at": string,"nonce_hash": string,"token": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"created_at"?: string,"expires_at"?: string,"nonce_hash"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tickets": {
                  Row: {
                    "created_at": string,"ticket_id": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"ticket_id": string,"token": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"ticket_id"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_tokens": {
                  Row: {
                    "device_secret_hash": string,"platform": string,"token": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "device_secret_hash": string,"platform": string,"token": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "device_secret_hash"?: string,"platform"?: string,"token"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"signals": {
                  Row: {
                    "cause": string,"cause_key": string,"computed_at": string,"evidence": NonNullable<Json>,"id": string,"kind": string,"local_date": string,"pushed_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cause": string,"cause_key": string,"computed_at"?: string,"evidence": NonNullable<Json>,"id"?: string,"kind": string,"local_date": string,"pushed_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "cause"?: string,"cause_key"?: string,"computed_at"?: string,"evidence"?: NonNullable<Json>,"id"?: string,"kind"?: string,"local_date"?: string,"pushed_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"usage_counters": {
                  Row: {
                    "count": number,"day": string,"kind": Database["public"]['Enums']["quota_kind"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count": number,"day": string,"kind": Database["public"]['Enums']["quota_kind"],"user_id": string
                  }
                  Update: {
                    "count"?: number,"day"?: string,"kind"?: Database["public"]['Enums']["quota_kind"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"weather_cache": {
                  Row: {
                    "fetched_at": string,"location_key": string,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "fetched_at"?: string,"location_key": string,"payload": NonNullable<Json>
                  }
                  Update: {
                    "fetched_at"?: string,"location_key"?: string,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invite":
{ Args: { "p_code": string,"p_locale": Database["public"]['Enums']["app_language"],"p_version": string }; Returns: string
                           },
"accept_terms":
{ Args: { "p_adult": boolean,"p_boundary": boolean,"p_health": boolean,"p_locale": Database["public"]['Enums']["app_language"],"p_version": string }; Returns: undefined
                           },
"accept_writing":
{ Args: { "p_id": string,"p_locale": Database["public"]['Enums']["app_language"],"p_version": string }; Returns: undefined
                           },
"care_keys":
{ Args: { "p_catalog": string }; Returns: (string)[]
                           },
"care_subset":
{ Args: { "p_catalog": string,"p_values": (string)[] }; Returns: boolean
                           },
"catalog_keys":
{ Args: { "p_catalog": string }; Returns: (string)[]
                           },
"claim_signal_push":
{ Args: { "p_cap": number,"p_cause_key": string,"p_same_cause_hours": number,"p_time_zone": string,"p_user_id": string }; Returns: {
              "language": string,"signal_id": string,"token": string
            }[]
                           },
"complete_onboarding":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"consume_quota":
{ Args: { "p_day": string,"p_kind": Database["public"]['Enums']["quota_kind"],"p_limit": number,"p_user_id": string }; Returns: boolean
                           },
"delete_agent_note":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_dose":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_episode":
{ Args: { "p_id": string }; Returns: undefined
                           },
"end_contact":
{ Args: { "p_id": string }; Returns: undefined
                           },
"end_episode":
{ Args: { "p_ended_at": string,"p_id": string }; Returns: undefined
                           },
"finish_push_claim":
{ Args: { "p_device_secret": string,"p_platform": string,"p_token": string,"p_user_id": string }; Returns: boolean
                           },
"forget_push_tickets":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"has_premium":
{ Args: { "p_user": string }; Returns: boolean
                           },
"invite_contact":
{ Args: { "p_label": string,"p_locale": Database["public"]['Enums']["app_language"],"p_role"?: string,"p_shared_name": string,"p_version": string }; Returns: Json
                           },
"is_catalog_subset":
{ Args: { "p_catalog": string,"p_values": (string)[] }; Returns: boolean
                           },
"keep_alive":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"log_care_dose":
{ Args: { "p_dose": Json,"p_id": string }; Returns: string
                           },
"log_dose":
{ Args: { "p_episode_id"?: string,"p_id": string,"p_medication_id": string,"p_taken_at": string }; Returns: undefined
                           },
"log_episode":
{ Args: { "p_fields": Json,"p_id": string,"p_started_at": string }; Returns: undefined
                           },
"log_moment":
{ Args: { "p_id": string,"p_moment": Json }; Returns: string
                           },
"monitor_targets":
{ Args: Record<PropertyKey, never>; Returns: {
              "coarse_lat": number,"coarse_lon": number,"following": (string)[],"known_triggers": (string)[],"language": string,"lock_screen_detail": boolean,"notify_daily_cap": number,"notify_end": string,"notify_start": string,"timezone": string,"user_id": string
            }[]
                           },
"prune_expired_caches":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"push_claim_attempt":
{ Args: { "p_nonce_hash": string,"p_token": string,"p_user_id": string }; Returns: string
                           },
"push_receipts_due":
{ Args: { "p_limit"?: number }; Returns: {
              "ticket_id": string,"token": string
            }[]
                           },
"record_inputs":
{ Args: { "p_since": string,"p_user_id": string }; Returns: Json
                           },
"register_push_token":
{ Args: { "p_device_secret": string,"p_platform": string,"p_token": string }; Returns: undefined
                           },
"remove_care_day":
{ Args: { "p_id"?: string,"p_local_date": string }; Returns: boolean
                           },
"remove_care_dose":
{ Args: { "p_day_part": string,"p_id"?: string,"p_local_date": string,"p_medication_id": string }; Returns: boolean
                           },
"remove_care_medication":
{ Args: { "p_medication_id": string }; Returns: boolean
                           },
"remove_moment":
{ Args: { "p_moment_id": string }; Returns: boolean
                           },
"request_monitor":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"save_agent_note":
{ Args: { "p_text": string }; Returns: string
                           },
"save_care_day":
{ Args: { "p_day": Json,"p_id": string }; Returns: string
                           },
"save_care_medication":
{ Args: { "p_id"?: string,"p_medication": Json }; Returns: string
                           },
"save_carer_check":
{ Args: { "p_fields": Json,"p_local_date": string }; Returns: undefined
                           },
"save_checkin":
{ Args: { "p_fields": Json,"p_local_date": string }; Returns: undefined
                           },
"save_habit_day":
{ Args: { "p_fields": Json,"p_local_date": string }; Returns: undefined
                           },
"save_medication":
{ Args: { "p_fields": Json,"p_id": string }; Returns: undefined
                           },
"save_push_tickets":
{ Args: { "p_tickets": Json,"p_user_id": string }; Returns: undefined
                           },
"save_signals":
{ Args: { "p_local_date": string,"p_signals": Json,"p_user_id": string }; Returns: {
              "cause": string,"cause_key": string,"pushed_at": string
            }[]
                           },
"set_ai_consent":
{ Args: { "p_enabled": boolean,"p_locale": Database["public"]['Enums']["app_language"],"p_version": string }; Returns: undefined
                           },
"set_contact_role":
{ Args: { "p_id": string,"p_locale": Database["public"]['Enums']["app_language"],"p_role": string,"p_version": string }; Returns: undefined
                           },
"set_dose_helped":
{ Args: { "p_helped"?: boolean,"p_id": string }; Returns: undefined
                           },
"shared_record":
{ Args: { "p_id": string }; Returns: Json
                           },
"shared_with_me":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"shared_name": string,"since": string
            }[]
                           },
"start_push_claim":
{ Args: { "p_code_hash": string,"p_nonce_hash": string,"p_token": string,"p_user_id": string }; Returns: boolean
                           },
"update_episode":
{ Args: { "p_fields": Json,"p_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "app_language": "en"|"es"|"pt","app_theme": "system"|"day"|"dark"|"dim","episode_source": "manual"|"voice"|"chat","medication_class": "simple_analgesic"|"triptan"|"ergot"|"opioid"|"combination_analgesic"|"gepant"|"other","medication_form": "oral"|"injection"|"nasal"|"other","medication_kind": "preventive"|"acute","medication_schedule": "daily"|"monthly"|"quarterly","quota_kind": "companion"|"dictation"|"screen"|"export"|"invite_code"|"care_moment"|"care_entry","sleep_band": "lt5"|"5_6"|"6_7"|"7_8"|"gt8","sleep_quality": "bad"|"ok"|"good","stress_level": "low"|"mid"|"high"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_language": ["en", "es", "pt"],"app_theme": ["system", "day", "dark", "dim"],"episode_source": ["manual", "voice", "chat"],"medication_class": ["simple_analgesic", "triptan", "ergot", "opioid", "combination_analgesic", "gepant", "other"],"medication_form": ["oral", "injection", "nasal", "other"],"medication_kind": ["preventive", "acute"],"medication_schedule": ["daily", "monthly", "quarterly"],"quota_kind": ["companion", "dictation", "screen", "export", "invite_code", "care_moment", "care_entry"],"sleep_band": ["lt5", "5_6", "6_7", "7_8", "gt8"],"sleep_quality": ["bad", "ok", "good"],"stress_level": ["low", "mid", "high"]
          }
        }
} as const
