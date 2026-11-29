export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          archived: boolean
          bank: string | null
          created_at: string
          currency: string
          iban_last4: string | null
          id: string
          name: string
          opening_balance_cents: number
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          bank?: string | null
          created_at?: string
          currency?: string
          iban_last4?: string | null
          id?: string
          name: string
          opening_balance_cents?: number
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          bank?: string | null
          created_at?: string
          currency?: string
          iban_last4?: string | null
          id?: string
          name?: string
          opening_balance_cents?: number
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      asset_prices: {
        Row: {
          asset_id: string
          close: number
          created_at: string
          currency: string
          date: string
          id: string
          source: string
          updated_at: string
          user_id: string
        }
        Insert: {
          asset_id: string
          close: number
          created_at?: string
          currency: string
          date: string
          id?: string
          source: string
          updated_at?: string
          user_id: string
        }
        Update: {
          asset_id?: string
          close?: number
          created_at?: string
          currency?: string
          date?: string
          id?: string
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_prices_asset_id_user_id_fkey"
            columns: ["asset_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      assets: {
        Row: {
          account_id: string | null
          archived: boolean
          broker: string | null
          created_at: string
          currency: string
          id: string
          kind: string
          name: string
          price_check_error: string | null
          price_provider: string
          prices_checked_on: string | null
          provider_id: string | null
          symbol: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          archived?: boolean
          broker?: string | null
          created_at?: string
          currency: string
          id?: string
          kind: string
          name: string
          price_check_error?: string | null
          price_provider: string
          prices_checked_on?: string | null
          provider_id?: string | null
          symbol: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          archived?: boolean
          broker?: string | null
          created_at?: string
          currency?: string
          id?: string
          kind?: string
          name?: string
          price_check_error?: string | null
          price_provider?: string
          prices_checked_on?: string | null
          provider_id?: string | null
          symbol?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assets_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      backgrounds: {
        Row: {
          created_at: string
          height: number | null
          id: string
          kind: string
          min_scrim_pct: number
          name: string
          poster_path: string | null
          scrim_pct: number
          size_bytes: number
          storage_path: string
          updated_at: string
          user_id: string
          width: number | null
        }
        Insert: {
          created_at?: string
          height?: number | null
          id?: string
          kind: string
          min_scrim_pct?: number
          name: string
          poster_path?: string | null
          scrim_pct?: number
          size_bytes: number
          storage_path: string
          updated_at?: string
          user_id?: string
          width?: number | null
        }
        Update: {
          created_at?: string
          height?: number | null
          id?: string
          kind?: string
          min_scrim_pct?: number
          name?: string
          poster_path?: string | null
          scrim_pct?: number
          size_bytes?: number
          storage_path?: string
          updated_at?: string
          user_id?: string
          width?: number | null
        }
        Relationships: []
      }
      budgets: {
        Row: {
          amount_cents: number
          category_id: string
          created_at: string
          id: string
          month: string
          rollover: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_cents: number
          category_id: string
          created_at?: string
          id?: string
          month: string
          rollover?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          category_id?: string
          created_at?: string
          id?: string
          month?: string
          rollover?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      calendar_source_calendars: {
        Row: {
          color: string | null
          created_at: string
          enabled: boolean
          external_id: string
          id: string
          mapping: Json | null
          name: string
          provider_color: string | null
          source_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          enabled?: boolean
          external_id: string
          id?: string
          mapping?: Json | null
          name: string
          provider_color?: string | null
          source_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          enabled?: boolean
          external_id?: string
          id?: string
          mapping?: Json | null
          name?: string
          provider_color?: string | null
          source_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_source_calendars_source_id_user_id_fkey"
            columns: ["source_id", "user_id"]
            isOneToOne: false
            referencedRelation: "calendar_sources"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      calendar_sources: {
        Row: {
          account_label: string | null
          created_at: string
          credentials_encrypted: string
          display_name: string | null
          enabled: boolean
          id: string
          last_error: string | null
          last_synced_at: string | null
          provider: string
          settings: Json
          status: string
          sync_started_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_label?: string | null
          created_at?: string
          credentials_encrypted: string
          display_name?: string | null
          enabled?: boolean
          id: string
          last_error?: string | null
          last_synced_at?: string | null
          provider: string
          settings?: Json
          status?: string
          sync_started_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_label?: string | null
          created_at?: string
          credentials_encrypted?: string
          display_name?: string | null
          enabled?: boolean
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          provider?: string
          settings?: Json
          status?: string
          sync_started_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          color: string
          created_at: string
          icon: string
          id: string
          kind: string
          name: string
          parent_id: string | null
          sort: number
          system_key: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          color: string
          created_at?: string
          icon: string
          id?: string
          kind: string
          name: string
          parent_id?: string | null
          sort?: number
          system_key?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          icon?: string
          id?: string
          kind?: string
          name?: string
          parent_id?: string | null
          sort?: number
          system_key?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      checkup_visits: {
        Row: {
          checkup_id: string
          created_at: string
          event_id: string | null
          id: string
          user_id: string
          visited_on: string
        }
        Insert: {
          checkup_id: string
          created_at?: string
          event_id?: string | null
          id?: string
          user_id?: string
          visited_on: string
        }
        Update: {
          checkup_id?: string
          created_at?: string
          event_id?: string | null
          id?: string
          user_id?: string
          visited_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkup_visits_checkup_fk"
            columns: ["checkup_id", "user_id"]
            isOneToOne: false
            referencedRelation: "checkups"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "checkup_visits_event_fk"
            columns: ["event_id", "user_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      checkups: {
        Row: {
          created_at: string
          doctor: string | null
          id: string
          interval_months: number
          name: string
          place: string | null
          remind_days_before: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          doctor?: string | null
          id?: string
          interval_months: number
          name: string
          place?: string | null
          remind_days_before?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          doctor?: string | null
          id?: string
          interval_months?: number
          name?: string
          place?: string | null
          remind_days_before?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      contacts: {
        Row: {
          created_at: string
          id: string
          name: string
          note: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          note?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          note?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      debt_payments: {
        Row: {
          amount_cents: number
          created_at: string
          date: string
          debt_id: string
          id: string
          note: string | null
          transaction_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          date: string
          debt_id: string
          id?: string
          note?: string | null
          transaction_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          date?: string
          debt_id?: string
          id?: string
          note?: string | null
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debt_payments_debt_id_user_id_fkey"
            columns: ["debt_id", "user_id"]
            isOneToOne: false
            referencedRelation: "debts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debt_payments_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      debts: {
        Row: {
          amount_cents: number
          contact_id: string
          created_at: string
          date: string
          description: string | null
          direction: string
          due_date: string | null
          id: string
          settled_at: string | null
          status: string
          transaction_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_cents: number
          contact_id: string
          created_at?: string
          date: string
          description?: string | null
          direction: string
          due_date?: string | null
          id?: string
          settled_at?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          contact_id?: string
          created_at?: string
          date?: string
          description?: string | null
          direction?: string
          due_date?: string | null
          id?: string
          settled_at?: string | null
          status?: string
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "debts_contact_id_user_id_fkey"
            columns: ["contact_id", "user_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "debts_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      events: {
        Row: {
          all_day: boolean
          checkup_id: string | null
          color: string | null
          created_at: string
          end_at: string | null
          end_date: string | null
          exdates: string[]
          id: string
          location: string | null
          note: string | null
          rrule: string | null
          start_at: string | null
          start_date: string | null
          tag: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          all_day?: boolean
          checkup_id?: string | null
          color?: string | null
          created_at?: string
          end_at?: string | null
          end_date?: string | null
          exdates?: string[]
          id?: string
          location?: string | null
          note?: string | null
          rrule?: string | null
          start_at?: string | null
          start_date?: string | null
          tag?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          all_day?: boolean
          checkup_id?: string | null
          color?: string | null
          created_at?: string
          end_at?: string | null
          end_date?: string | null
          exdates?: string[]
          id?: string
          location?: string | null
          note?: string | null
          rrule?: string | null
          start_at?: string | null
          start_date?: string | null
          tag?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_checkup_fk"
            columns: ["checkup_id", "user_id"]
            isOneToOne: false
            referencedRelation: "checkups"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      external_events: {
        Row: {
          all_day: boolean
          created_at: string
          end_at: string | null
          end_date: string | null
          external_id: string
          ical_uid: string | null
          id: string
          location: string | null
          source_calendar_id: string
          start_at: string | null
          start_date: string | null
          synced_at: string
          title: string
          updated_at: string
          url: string | null
          user_id: string
        }
        Insert: {
          all_day: boolean
          created_at?: string
          end_at?: string | null
          end_date?: string | null
          external_id: string
          ical_uid?: string | null
          id?: string
          location?: string | null
          source_calendar_id: string
          start_at?: string | null
          start_date?: string | null
          synced_at: string
          title: string
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          all_day?: boolean
          created_at?: string
          end_at?: string | null
          end_date?: string | null
          external_id?: string
          ical_uid?: string | null
          id?: string
          location?: string | null
          source_calendar_id?: string
          start_at?: string | null
          start_date?: string | null
          synced_at?: string
          title?: string
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_events_source_calendar_id_user_id_fkey"
            columns: ["source_calendar_id", "user_id"]
            isOneToOne: false
            referencedRelation: "calendar_source_calendars"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      goal_milestones: {
        Row: {
          created_at: string
          done: boolean
          done_at: string | null
          due_date: string | null
          goal_id: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          done?: boolean
          done_at?: string | null
          due_date?: string | null
          goal_id: string
          id?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          done?: boolean
          done_at?: string | null
          due_date?: string | null
          goal_id?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_milestones_goal_id_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      goals: {
        Row: {
          area: string
          color: string
          created_at: string
          deadline: string | null
          description: string | null
          icon: string
          id: string
          manual_progress_percent: number | null
          name: string
          progress_mode: string
          progress_weights: Json | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          area: string
          color: string
          created_at?: string
          deadline?: string | null
          description?: string | null
          icon: string
          id?: string
          manual_progress_percent?: number | null
          name: string
          progress_mode?: string
          progress_weights?: Json | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          area?: string
          color?: string
          created_at?: string
          deadline?: string | null
          description?: string | null
          icon?: string
          id?: string
          manual_progress_percent?: number | null
          name?: string
          progress_mode?: string
          progress_weights?: Json | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      habit_logs: {
        Row: {
          count: number
          created_at: string
          date: string
          habit_id: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          count?: number
          created_at?: string
          date: string
          habit_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          count?: number
          created_at?: string
          date?: string
          habit_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_fkey"
            columns: ["habit_id", "user_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      habits: {
        Row: {
          archived: boolean
          color: string
          created_at: string
          frequency_times_per_week: number | null
          frequency_type: string
          frequency_weekdays: number[] | null
          goal_id: string | null
          icon: string
          id: string
          name: string
          target_count: number | null
          target_unit: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          color: string
          created_at?: string
          frequency_times_per_week?: number | null
          frequency_type: string
          frequency_weekdays?: number[] | null
          goal_id?: string | null
          icon: string
          id?: string
          name: string
          target_count?: number | null
          target_unit?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          color?: string
          created_at?: string
          frequency_times_per_week?: number | null
          frequency_type?: string
          frequency_weekdays?: number[] | null
          goal_id?: string | null
          icon?: string
          id?: string
          name?: string
          target_count?: number | null
          target_unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habits_goal_id_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      investment_plan_allocations: {
        Row: {
          asset_id: string | null
          created_at: string
          expected_return_bp: number
          id: string
          percent_bp: number
          plan_id: string
          savings_goal_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          asset_id?: string | null
          created_at?: string
          expected_return_bp?: number
          id?: string
          percent_bp: number
          plan_id: string
          savings_goal_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          asset_id?: string | null
          created_at?: string
          expected_return_bp?: number
          id?: string
          percent_bp?: number
          plan_id?: string
          savings_goal_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_plan_allocations_asset_id_user_id_fkey"
            columns: ["asset_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "investment_plan_allocations_plan_id_user_id_fkey"
            columns: ["plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "investment_plans"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "investment_plan_allocations_savings_goal_id_user_id_fkey"
            columns: ["savings_goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "savings_goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      investment_plans: {
        Row: {
          active: boolean
          created_at: string
          expected_return_bp: number
          horizon_years: number
          id: string
          monthly_cents: number
          name: string
          start_date: string
          updated_at: string
          user_id: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          expected_return_bp: number
          horizon_years: number
          id?: string
          monthly_cents: number
          name: string
          start_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          expected_return_bp?: number
          horizon_years?: number
          id?: string
          monthly_cents?: number
          name?: string
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      investment_transactions: {
        Row: {
          account_id: string | null
          amount_cents: number
          amount_eur_cents: number
          asset_id: string
          created_at: string
          currency: string
          date: string
          fee_cents: number
          fee_eur_cents: number
          id: string
          note: string | null
          quantity: number | null
          transaction_id: string | null
          type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          amount_cents: number
          amount_eur_cents: number
          asset_id: string
          created_at?: string
          currency: string
          date: string
          fee_cents?: number
          fee_eur_cents?: number
          id?: string
          note?: string | null
          quantity?: number | null
          transaction_id?: string | null
          type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount_cents?: number
          amount_eur_cents?: number
          asset_id?: string
          created_at?: string
          currency?: string
          date?: string
          fee_cents?: number
          fee_eur_cents?: number
          id?: string
          note?: string | null
          quantity?: number | null
          transaction_id?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_transactions_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "investment_transactions_asset_id_user_id_fkey"
            columns: ["asset_id", "user_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "investment_transactions_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      projects: {
        Row: {
          archived: boolean
          color: string
          created_at: string
          icon: string
          id: string
          name: string
          position: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          color: string
          created_at?: string
          icon: string
          id?: string
          name: string
          position: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          color?: string
          created_at?: string
          icon?: string
          id?: string
          name?: string
          position?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recurring_payments: {
        Row: {
          account_id: string
          active: boolean
          amount_cents: number
          category_id: string | null
          created_at: string
          id: string
          mode: string
          name: string
          next_due: string
          rrule: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          active?: boolean
          amount_cents: number
          category_id?: string | null
          created_at?: string
          id?: string
          mode: string
          name: string
          next_due: string
          rrule: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          active?: boolean
          amount_cents?: number
          category_id?: string | null
          created_at?: string
          id?: string
          mode?: string
          name?: string
          next_due?: string
          rrule?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_payments_account_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "recurring_payments_category_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      savings_contributions: {
        Row: {
          amount_cents: number
          created_at: string
          date: string
          id: string
          note: string | null
          savings_goal_id: string
          transaction_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          date: string
          id?: string
          note?: string | null
          savings_goal_id: string
          transaction_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          savings_goal_id?: string
          transaction_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_contributions_savings_goal_id_user_id_fkey"
            columns: ["savings_goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "savings_goals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "savings_contributions_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      savings_goals: {
        Row: {
          account_id: string | null
          color: string | null
          created_at: string
          goal_id: string | null
          icon: string | null
          id: string
          name: string
          status: string
          target_cents: number
          target_date: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          color?: string | null
          created_at?: string
          goal_id?: string | null
          icon?: string | null
          id?: string
          name: string
          status?: string
          target_cents: number
          target_date?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          color?: string | null
          created_at?: string
          goal_id?: string | null
          icon?: string | null
          id?: string
          name?: string
          status?: string
          target_cents?: number
          target_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "savings_goals_account_id_user_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "savings_goals_goal_id_user_id_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tags: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      task_tags: {
        Row: {
          created_at: string
          tag_id: string
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          tag_id: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          tag_id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_tags_tag_id_fkey"
            columns: ["tag_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "task_tags_task_id_fkey"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tasks: {
        Row: {
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          due_time: string | null
          generated_from_task_id: string | null
          goal_id: string | null
          id: string
          parent_id: string | null
          position: string
          priority: string
          project_id: string | null
          rrule: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          generated_from_task_id?: string | null
          goal_id?: string | null
          id?: string
          parent_id?: string | null
          position: string
          priority?: string
          project_id?: string | null
          rrule?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          generated_from_task_id?: string | null
          goal_id?: string | null
          id?: string
          parent_id?: string | null
          position?: string
          priority?: string
          project_id?: string | null
          rrule?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_generated_from_task_id_fkey"
            columns: ["generated_from_task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tasks_goal_id_fkey"
            columns: ["goal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tasks_parent_id_fkey"
            columns: ["parent_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id", "user_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string
          amount_cents: number
          category_id: string | null
          counterparty: string | null
          created_at: string
          date: string
          dedupe_hash: string | null
          description: string | null
          id: string
          import_id: string | null
          note: string | null
          recurring_payment_id: string | null
          source: string
          transfer_group_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount_cents: number
          category_id?: string | null
          counterparty?: string | null
          created_at?: string
          date: string
          dedupe_hash?: string | null
          description?: string | null
          id?: string
          import_id?: string | null
          note?: string | null
          recurring_payment_id?: string | null
          source: string
          transfer_group_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          amount_cents?: number
          category_id?: string | null
          counterparty?: string | null
          created_at?: string
          date?: string
          dedupe_hash?: string | null
          description?: string | null
          id?: string
          import_id?: string | null
          note?: string | null
          recurring_payment_id?: string | null
          source?: string
          transfer_group_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id", "user_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_recurring_payment_id_fkey"
            columns: ["recurring_payment_id", "user_id"]
            isOneToOne: false
            referencedRelation: "recurring_payments"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      user_settings: {
        Row: {
          active_weather_location: string
          background_id: string | null
          calendar_prefs: Json
          created_at: string
          custom_accent: string | null
          custom_accent_contrast: string | null
          display_name: string | null
          id: string
          keyboard_shortcuts: boolean
          theme: string
          updated_at: string
          user_id: string
          video_on_mobile: boolean
          weather_locations: Json
        }
        Insert: {
          active_weather_location?: string
          background_id?: string | null
          calendar_prefs?: Json
          created_at?: string
          custom_accent?: string | null
          custom_accent_contrast?: string | null
          display_name?: string | null
          id?: string
          keyboard_shortcuts?: boolean
          theme?: string
          updated_at?: string
          user_id: string
          video_on_mobile?: boolean
          weather_locations?: Json
        }
        Update: {
          active_weather_location?: string
          background_id?: string | null
          calendar_prefs?: Json
          created_at?: string
          custom_accent?: string | null
          custom_accent_contrast?: string | null
          display_name?: string | null
          id?: string
          keyboard_shortcuts?: boolean
          theme?: string
          updated_at?: string
          user_id?: string
          video_on_mobile?: boolean
          weather_locations?: Json
        }
        Relationships: [
          {
            foreignKeyName: "user_settings_background_fk"
            columns: ["background_id", "user_id"]
            isOneToOne: false
            referencedRelation: "backgrounds"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
