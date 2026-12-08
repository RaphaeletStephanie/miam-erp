// Généré depuis Supabase (generate_typescript_types). Ne pas modifier à la main.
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      bp_assumptions: {
        Row: {
          rationale: string | null
          cogs_ratio: number | null
          extra_cost_per_sale_ht: number
          created_at: string
          id: string
          label: string
          lever: Database["public"]["Enums"]["bp_lever"]
          monthly_factor: number
          monthly_override: Json | null
          payment_delay_days: number
          ramp_months: number
          recipe_id: string | null
          scenario_id: string
          start_month: number
          unit_price_ht: number | null
          units_per_sale: number
          updated_at: string
          vat_rate: number
          volume_start: number
          volume_target: number
        }
        ComputedFields: never
        Insert: {
          rationale?: string | null
          cogs_ratio?: number | null
          extra_cost_per_sale_ht?: number
          created_at?: string
          id?: string
          label: string
          lever: Database["public"]["Enums"]["bp_lever"]
          monthly_factor?: number
          monthly_override?: Json | null
          payment_delay_days?: number
          ramp_months?: number
          recipe_id?: string | null
          scenario_id: string
          start_month?: number
          unit_price_ht?: number | null
          units_per_sale?: number
          updated_at?: string
          vat_rate?: number
          volume_start?: number
          volume_target?: number
        }
        Update: {
          rationale?: string | null
          cogs_ratio?: number | null
          extra_cost_per_sale_ht?: number
          created_at?: string
          id?: string
          label?: string
          lever?: Database["public"]["Enums"]["bp_lever"]
          monthly_factor?: number
          monthly_override?: Json | null
          payment_delay_days?: number
          ramp_months?: number
          recipe_id?: string | null
          scenario_id?: string
          start_month?: number
          unit_price_ht?: number | null
          units_per_sale?: number
          updated_at?: string
          vat_rate?: number
          volume_start?: number
          volume_target?: number
        }
        Relationships: [
          {
            foreignKeyName: "bp_assumptions_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bp_assumptions_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "bp_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      bp_expenses: {
        Row: {
          rationale: string | null
          yearly_amounts: Json | null
          annual_growth_pct: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          end_month: number | null
          id: string
          label: string
          monthly_amount_ht: number
          scenario_id: string
          social_charges_pct: number
          start_month: number
          updated_at: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          rationale?: string | null
          yearly_amounts?: Json | null
          annual_growth_pct?: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          end_month?: number | null
          id?: string
          label: string
          monthly_amount_ht?: number
          scenario_id: string
          social_charges_pct?: number
          start_month?: number
          updated_at?: string
          vat_rate?: number
        }
        Update: {
          rationale?: string | null
          yearly_amounts?: Json | null
          annual_growth_pct?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          end_month?: number | null
          id?: string
          label?: string
          monthly_amount_ht?: number
          scenario_id?: string
          social_charges_pct?: number
          start_month?: number
          updated_at?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "bp_expenses_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "bp_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      bp_loans: {
        Row: {
          amount: number
          annual_rate_pct: number
          created_at: string
          deferral_months: number
          duration_months: number
          id: string
          kind: Database["public"]["Enums"]["funding_kind"]
          label: string
          scenario_id: string
          start_month: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          annual_rate_pct?: number
          created_at?: string
          deferral_months?: number
          duration_months?: number
          id?: string
          kind: Database["public"]["Enums"]["funding_kind"]
          label: string
          scenario_id: string
          start_month?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          annual_rate_pct?: number
          created_at?: string
          deferral_months?: number
          duration_months?: number
          id?: string
          kind?: Database["public"]["Enums"]["funding_kind"]
          label?: string
          scenario_id?: string
          start_month?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bp_loans_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "bp_scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      bp_scenarios: {
        Row: {
          notes: string | null
          created_at: string
          horizon_months: number
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["scenario_kind"]
          name: string
          settings: NonNullable<Json>
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          notes?: string | null
          created_at?: string
          horizon_months?: number
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["scenario_kind"]
          name: string
          settings?: NonNullable<Json>
          start_date?: string
          updated_at?: string
        }
        Update: {
          notes?: string | null
          created_at?: string
          horizon_months?: number
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["scenario_kind"]
          name?: string
          settings?: NonNullable<Json>
          start_date?: string
          updated_at?: string
        }
        Relationships: []
      }
      equipments: {
        Row: {
          amortization_months: number | null
          capacity_kg: number | null
          capex_ht: number
          cold_bins: number | null
          commissioning_date: string | null
          cookies_per_tray: number | null
          created_at: string
          cycle_minutes: number | null
          financing: Database["public"]["Enums"]["financing_mode"]
          id: string
          last_maintenance_at: string | null
          maintenance_every_days: number | null
          monthly_payment_ht: number
          name: string
          notes: string | null
          sales_point_id: string | null
          slots_capacity: number | null
          status: Database["public"]["Enums"]["equipment_status"]
          trays_per_oven: number | null
          type: Database["public"]["Enums"]["equipment_type"]
          updated_at: string
          workstations: number | null
        }
        ComputedFields: never
        Insert: {
          amortization_months?: number | null
          capacity_kg?: number | null
          capex_ht?: number
          cold_bins?: number | null
          commissioning_date?: string | null
          cookies_per_tray?: number | null
          created_at?: string
          cycle_minutes?: number | null
          financing?: Database["public"]["Enums"]["financing_mode"]
          id?: string
          last_maintenance_at?: string | null
          maintenance_every_days?: number | null
          monthly_payment_ht?: number
          name: string
          notes?: string | null
          sales_point_id?: string | null
          slots_capacity?: number | null
          status?: Database["public"]["Enums"]["equipment_status"]
          trays_per_oven?: number | null
          type: Database["public"]["Enums"]["equipment_type"]
          updated_at?: string
          workstations?: number | null
        }
        Update: {
          amortization_months?: number | null
          capacity_kg?: number | null
          capex_ht?: number
          cold_bins?: number | null
          commissioning_date?: string | null
          cookies_per_tray?: number | null
          created_at?: string
          cycle_minutes?: number | null
          financing?: Database["public"]["Enums"]["financing_mode"]
          id?: string
          last_maintenance_at?: string | null
          maintenance_every_days?: number | null
          monthly_payment_ht?: number
          name?: string
          notes?: string | null
          sales_point_id?: string | null
          slots_capacity?: number | null
          status?: Database["public"]["Enums"]["equipment_status"]
          trays_per_oven?: number | null
          type?: Database["public"]["Enums"]["equipment_type"]
          updated_at?: string
          workstations?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "equipments_sales_point_id_fkey"
            columns: ["sales_point_id"]
            isOneToOne: false
            referencedRelation: "sales_points"
            referencedColumns: ["id"]
          },
        ]
      }
      haccp_logs: {
        Row: {
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          equipment_id: string | null
          expiry_date: string | null
          id: string
          ingredient_id: string | null
          is_compliant: boolean
          kind: Database["public"]["Enums"]["haccp_kind"]
          lot_number: string | null
          notes: string | null
          temperature_c: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          equipment_id?: string | null
          expiry_date?: string | null
          id?: string
          ingredient_id?: string | null
          is_compliant?: boolean
          kind: Database["public"]["Enums"]["haccp_kind"]
          lot_number?: string | null
          notes?: string | null
          temperature_c?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          equipment_id?: string | null
          expiry_date?: string | null
          id?: string
          ingredient_id?: string | null
          is_compliant?: boolean
          kind?: Database["public"]["Enums"]["haccp_kind"]
          lot_number?: string | null
          notes?: string | null
          temperature_c?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "haccp_logs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "haccp_logs_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "haccp_logs_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          allergens: string[]
          created_at: string
          density: number | null
          family: string | null
          id: string
          is_fictitious: boolean
          is_local: boolean
          is_organic: boolean
          kind: Database["public"]["Enums"]["ingredient_kind"]
          loss_pct: number
          min_stock: number
          name: string
          needs_completion: boolean
          previous_unit_cost_ht: number | null
          price_history: NonNullable<Json>
          price_updated_at: string | null
          purchase_unit: Database["public"]["Enums"]["purchase_unit"]
          supplier: string | null
          unit_cost_ht: number
          unit_weight_g: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          created_at?: string
          density?: number | null
          family?: string | null
          id?: string
          is_fictitious?: boolean
          is_local?: boolean
          is_organic?: boolean
          kind?: Database["public"]["Enums"]["ingredient_kind"]
          loss_pct?: number
          min_stock?: number
          name: string
          needs_completion?: boolean
          previous_unit_cost_ht?: number | null
          price_history?: NonNullable<Json>
          price_updated_at?: string | null
          purchase_unit?: Database["public"]["Enums"]["purchase_unit"]
          supplier?: string | null
          unit_cost_ht?: number
          unit_weight_g?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allergens?: string[]
          created_at?: string
          density?: number | null
          family?: string | null
          id?: string
          is_fictitious?: boolean
          is_local?: boolean
          is_organic?: boolean
          kind?: Database["public"]["Enums"]["ingredient_kind"]
          loss_pct?: number
          min_stock?: number
          name?: string
          needs_completion?: boolean
          previous_unit_cost_ht?: number | null
          price_history?: NonNullable<Json>
          price_updated_at?: string | null
          purchase_unit?: Database["public"]["Enums"]["purchase_unit"]
          supplier?: string | null
          unit_cost_ht?: number
          unit_weight_g?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ingredients_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          label: string
          order_id: string
          quantity: number
          recipe_id: string | null
          total_ht: number
          total_vat: number
          unit_cogs_ht: number
          unit_price_ht: number
          unit_price_ttc: number | null
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          order_id: string
          quantity: number
          recipe_id?: string | null
          total_ht?: number
          total_vat?: number
          unit_cogs_ht?: number
          unit_price_ht: number
          unit_price_ttc?: number | null
          vat_rate: number
        }
        Update: {
          id?: string
          label?: string
          order_id?: string
          quantity?: number
          recipe_id?: string | null
          total_ht?: number
          total_vat?: number
          unit_cogs_ht?: number
          unit_price_ht?: number
          unit_price_ttc?: number | null
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          channel: Database["public"]["Enums"]["sales_channel"]
          consumption: Database["public"]["Enums"]["consumption_mode"]
          created_at: string
          created_by: string | null
          customer_name: string | null
          doc_type: Database["public"]["Enums"]["doc_type"]
          due_date: string | null
          id: string
          invoice_id: string | null
          issued_at: string
          notes: string | null
          number: string | null
          payment_method: Database["public"]["Enums"]["payment_method"] | null
          sales_point_id: string | null
          session_id: string | null
          source_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          subscription_id: string | null
          total_cogs: number
          total_ht: number
          total_ttc: number
          total_vat: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["sales_channel"]
          consumption?: Database["public"]["Enums"]["consumption_mode"]
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          doc_type: Database["public"]["Enums"]["doc_type"]
          due_date?: string | null
          id?: string
          invoice_id?: string | null
          issued_at?: string
          notes?: string | null
          number?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          sales_point_id?: string | null
          session_id?: string | null
          source_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subscription_id?: string | null
          total_cogs?: number
          total_ht?: number
          total_ttc?: number
          total_vat?: number
          updated_at?: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["sales_channel"]
          consumption?: Database["public"]["Enums"]["consumption_mode"]
          created_at?: string
          created_by?: string | null
          customer_name?: string | null
          doc_type?: Database["public"]["Enums"]["doc_type"]
          due_date?: string | null
          id?: string
          invoice_id?: string | null
          issued_at?: string
          notes?: string | null
          number?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"] | null
          sales_point_id?: string | null
          session_id?: string | null
          source_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          subscription_id?: string | null
          total_cogs?: number
          total_ht?: number
          total_ttc?: number
          total_vat?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_sales_point_id_fkey"
            columns: ["sales_point_id"]
            isOneToOne: false
            referencedRelation: "sales_points"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workshop_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          email: string | null
          id: string
          specialty_profile: Database["public"]["Enums"]["specialty_profile"]
          ui_preferences: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          specialty_profile: Database["public"]["Enums"]["specialty_profile"]
          ui_preferences?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          specialty_profile?: Database["public"]["Enums"]["specialty_profile"]
          ui_preferences?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      recipe_equipments: {
        Row: {
          created_at: string
          equipment_id: string
          id: string
          note: string | null
          recipe_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipment_id: string
          id?: string
          note?: string | null
          recipe_id: string
        }
        Update: {
          created_at?: string
          equipment_id?: string
          id?: string
          note?: string | null
          recipe_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_equipments_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_equipments_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_items: {
        Row: {
          child_recipe_id: string | null
          id: string
          ingredient_id: string | null
          position: number
          quantity: number
          recipe_id: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          child_recipe_id?: string | null
          id?: string
          ingredient_id?: string | null
          position?: number
          quantity: number
          recipe_id: string
          unit?: string | null
        }
        Update: {
          child_recipe_id?: string | null
          id?: string
          ingredient_id?: string | null
          position?: number
          quantity?: number
          recipe_id?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "recipe_items_child_recipe_id_fkey"
            columns: ["child_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_items_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_items_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          bake_loss_pct: number
          bake_min: number | null
          bake_temp_c: number | null
          cake_format: string | null
          cake_type: string | null
          composition: NonNullable<Json>
          created_at: string
          daily_shop_forecast: number
          ddm_unit: string | null
          ddm_value: number | null
          description: string | null
          feu_green_max: number
          feu_orange_max: number
          gamme: string | null
          id: string
          is_active: boolean
          is_fictitious: boolean
          kind: Database["public"]["Enums"]["recipe_kind"]
          name: string
          notes: string | null
          prep_category: string | null
          prep_min: number | null
          price_showcase_ht: number | null
          price_ttc: number | null
          price_vending_ttc: number | null
          price_wholesale_ht: number | null
          process_loss_pct: number
          rest_min: number | null
          sheet_ingredients: NonNullable<Json>
          shelf_life_days: number | null
          shelf_life_frozen_days: number | null
          steps: NonNullable<Json>
          tips: string | null
          unit_weight_g: number | null
          updated_at: string
          updated_by: string | null
          utensils: string[]
          vat_rate: number
          yield_label: string
          yield_units: number
          yield_weight_g: number | null
        }
        ComputedFields: never
        Insert: {
          bake_loss_pct?: number
          bake_min?: number | null
          bake_temp_c?: number | null
          cake_format?: string | null
          cake_type?: string | null
          composition?: NonNullable<Json>
          created_at?: string
          daily_shop_forecast?: number
          ddm_unit?: string | null
          ddm_value?: number | null
          description?: string | null
          feu_green_max?: number
          feu_orange_max?: number
          gamme?: string | null
          id?: string
          is_active?: boolean
          is_fictitious?: boolean
          kind: Database["public"]["Enums"]["recipe_kind"]
          name: string
          notes?: string | null
          prep_category?: string | null
          prep_min?: number | null
          price_showcase_ht?: number | null
          price_ttc?: number | null
          price_vending_ttc?: number | null
          price_wholesale_ht?: number | null
          process_loss_pct?: number
          rest_min?: number | null
          sheet_ingredients?: NonNullable<Json>
          shelf_life_days?: number | null
          shelf_life_frozen_days?: number | null
          steps?: NonNullable<Json>
          tips?: string | null
          unit_weight_g?: number | null
          updated_at?: string
          updated_by?: string | null
          utensils?: string[]
          vat_rate?: number
          yield_label?: string
          yield_units?: number
          yield_weight_g?: number | null
        }
        Update: {
          bake_loss_pct?: number
          bake_min?: number | null
          bake_temp_c?: number | null
          cake_format?: string | null
          cake_type?: string | null
          composition?: NonNullable<Json>
          created_at?: string
          daily_shop_forecast?: number
          ddm_unit?: string | null
          ddm_value?: number | null
          description?: string | null
          feu_green_max?: number
          feu_orange_max?: number
          gamme?: string | null
          id?: string
          is_active?: boolean
          is_fictitious?: boolean
          kind?: Database["public"]["Enums"]["recipe_kind"]
          name?: string
          notes?: string | null
          prep_category?: string | null
          prep_min?: number | null
          price_showcase_ht?: number | null
          price_ttc?: number | null
          price_vending_ttc?: number | null
          price_wholesale_ht?: number | null
          process_loss_pct?: number
          rest_min?: number | null
          sheet_ingredients?: NonNullable<Json>
          shelf_life_days?: number | null
          shelf_life_frozen_days?: number | null
          steps?: NonNullable<Json>
          tips?: string | null
          unit_weight_g?: number | null
          updated_at?: string
          updated_by?: string | null
          utensils?: string[]
          vat_rate?: number
          yield_label?: string
          yield_units?: number
          yield_weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "recipes_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_points: {
        Row: {
          address: string | null
          contact_name: string | null
          created_at: string
          discount_pct: number
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          payment_terms_days: number
          phone: string | null
          pricing_mode: Database["public"]["Enums"]["pricing_mode"]
          reseller_category:
            | Database["public"]["Enums"]["reseller_category"]
            | null
          type: Database["public"]["Enums"]["sales_point_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          discount_pct?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          payment_terms_days?: number
          phone?: string | null
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"]
          reseller_category?:
            | Database["public"]["Enums"]["reseller_category"]
            | null
          type: Database["public"]["Enums"]["sales_point_type"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          created_at?: string
          discount_pct?: number
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          payment_terms_days?: number
          phone?: string | null
          pricing_mode?: Database["public"]["Enums"]["pricing_mode"]
          reseller_category?:
            | Database["public"]["Enums"]["reseller_category"]
            | null
          type?: Database["public"]["Enums"]["sales_point_type"]
          updated_at?: string
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          batch_ref: string | null
          created_at: string
          created_by: string | null
          expiry_date: string | null
          id: string
          ingredient_id: string | null
          lot_number: string | null
          notes: string | null
          order_id: string | null
          quantity: number
          reason: Database["public"]["Enums"]["movement_reason"]
          recipe_id: string | null
          sales_point_id: string | null
          unit_cost_ht: number | null
          zone: Database["public"]["Enums"]["stock_zone"]
        }
        ComputedFields: never
        Insert: {
          batch_ref?: string | null
          created_at?: string
          created_by?: string | null
          expiry_date?: string | null
          id?: string
          ingredient_id?: string | null
          lot_number?: string | null
          notes?: string | null
          order_id?: string | null
          quantity: number
          reason: Database["public"]["Enums"]["movement_reason"]
          recipe_id?: string | null
          sales_point_id?: string | null
          unit_cost_ht?: number | null
          zone: Database["public"]["Enums"]["stock_zone"]
        }
        Update: {
          batch_ref?: string | null
          created_at?: string
          created_by?: string | null
          expiry_date?: string | null
          id?: string
          ingredient_id?: string | null
          lot_number?: string | null
          notes?: string | null
          order_id?: string | null
          quantity?: number
          reason?: Database["public"]["Enums"]["movement_reason"]
          recipe_id?: string | null
          sales_point_id?: string | null
          unit_cost_ht?: number | null
          zone?: Database["public"]["Enums"]["stock_zone"]
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_sales_point_id_fkey"
            columns: ["sales_point_id"]
            isOneToOne: false
            referencedRelation: "sales_points"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          allergens: string[]
          created_at: string
          created_by: string | null
          customer_name: string
          delivery_address: string | null
          delivery_mode: Database["public"]["Enums"]["delivery_mode"]
          email: string | null
          end_date: string | null
          formula_id: string
          frequency: Database["public"]["Enums"]["sub_frequency"]
          id: string
          locker_code: string | null
          locker_sales_point_id: string | null
          next_delivery_date: string | null
          notes: string | null
          phone: string | null
          start_date: string
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          created_at?: string
          created_by?: string | null
          customer_name: string
          delivery_address?: string | null
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"]
          email?: string | null
          end_date?: string | null
          formula_id: string
          frequency?: Database["public"]["Enums"]["sub_frequency"]
          id?: string
          locker_code?: string | null
          locker_sales_point_id?: string | null
          next_delivery_date?: string | null
          notes?: string | null
          phone?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          allergens?: string[]
          created_at?: string
          created_by?: string | null
          customer_name?: string
          delivery_address?: string | null
          delivery_mode?: Database["public"]["Enums"]["delivery_mode"]
          email?: string | null
          end_date?: string | null
          formula_id?: string
          frequency?: Database["public"]["Enums"]["sub_frequency"]
          id?: string
          locker_code?: string | null
          locker_sales_point_id?: string | null
          next_delivery_date?: string | null
          notes?: string | null
          phone?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_formula_id_fkey"
            columns: ["formula_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_locker_sales_point_id_fkey"
            columns: ["locker_sales_point_id"]
            isOneToOne: false
            referencedRelation: "sales_points"
            referencedColumns: ["id"]
          },
        ]
      }
      workshop_bookings: {
        Row: {
          allergens: string[]
          amount_ttc: number
          contact: string | null
          created_at: string
          created_by: string | null
          deposit_ttc: number
          id: string
          notes: string | null
          participant_name: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          public_order_ref: string | null
          seats: number
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allergens?: string[]
          amount_ttc?: number
          contact?: string | null
          created_at?: string
          created_by?: string | null
          deposit_ttc?: number
          id?: string
          notes?: string | null
          participant_name: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          public_order_ref?: string | null
          seats?: number
          session_id: string
          updated_at?: string
        }
        Update: {
          allergens?: string[]
          amount_ttc?: number
          contact?: string | null
          created_at?: string
          created_by?: string | null
          deposit_ttc?: number
          id?: string
          notes?: string | null
          participant_name?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          public_order_ref?: string | null
          seats?: number
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workshop_bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workshop_bookings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workshop_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workshop_sessions: {
        Row: {
          capacity: number
          client_name: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          group_label: string | null
          id: string
          locked_equipment_ids: string[]
          notes: string | null
          starts_at: string
          status: Database["public"]["Enums"]["session_status"]
          updated_at: string
          workshop_id: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          client_name?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          group_label?: string | null
          id?: string
          locked_equipment_ids?: string[]
          notes?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["session_status"]
          updated_at?: string
          workshop_id: string
        }
        Update: {
          capacity?: number
          client_name?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          group_label?: string | null
          id?: string
          locked_equipment_ids?: string[]
          notes?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          updated_at?: string
          workshop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workshop_sessions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workshop_sessions_workshop_id_fkey"
            columns: ["workshop_id"]
            isOneToOne: false
            referencedRelation: "workshops"
            referencedColumns: ["id"]
          },
        ]
      }
      workshops: {
        Row: {
          audience_type: Database["public"]["Enums"]["audience_type"]
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          kit_extra_cost_ht: number
          kit_recipe_id: string | null
          max_participants: number
          name: string
          oven_minutes: number
          prep_minutes: number
          staff_count: number
          labor_rate_ht: number
          oven_cost_per_hour_ht: number
          session_cost_ht: number
          overhead_per_session_ht: number
          price_ht: number
          pricing: Database["public"]["Enums"]["workshop_pricing"]
          required_equipment_ids: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience_type: Database["public"]["Enums"]["audience_type"]
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          kit_extra_cost_ht?: number
          kit_recipe_id?: string | null
          max_participants: number
          name: string
          oven_minutes?: number
          prep_minutes?: number
          staff_count?: number
          labor_rate_ht?: number
          oven_cost_per_hour_ht?: number
          session_cost_ht?: number
          overhead_per_session_ht?: number
          price_ht?: number
          pricing?: Database["public"]["Enums"]["workshop_pricing"]
          required_equipment_ids?: string[]
          updated_at?: string
        }
        Update: {
          audience_type?: Database["public"]["Enums"]["audience_type"]
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          kit_extra_cost_ht?: number
          kit_recipe_id?: string | null
          max_participants?: number
          name?: string
          oven_minutes?: number
          prep_minutes?: number
          staff_count?: number
          labor_rate_ht?: number
          oven_cost_per_hour_ht?: number
          session_cost_ht?: number
          overhead_per_session_ht?: number
          price_ht?: number
          pricing?: Database["public"]["Enums"]["workshop_pricing"]
          required_equipment_ids?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workshops_kit_recipe_id_fkey"
            columns: ["kit_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      stock_levels: {
        Row: {
          ingredient_id: string | null
          quantity: number | null
          recipe_id: string | null
          sales_point_id: string | null
          zone: Database["public"]["Enums"]["stock_zone"] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_movements_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_sales_point_id_fkey"
            columns: ["sales_point_id"]
            isOneToOne: false
            referencedRelation: "sales_points"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      inco_valid: { Args: { a: string[] }; Returns: boolean }
      is_co_gerant: { Args: Record<PropertyKey, never>; Returns: boolean }
      recipe_allergens: { Args: { p_recipe: string }; Returns: string[] }
    }
    Enums: {
      audience_type: "B2C" | "B2G"
      bp_lever:
        | "COMPTOIR"
        | "VENTE_EN_LIGNE"
        | "ABONNEMENT"
        | "DISTRIBUTEUR"
        | "REVENDEUR"
        | "ATELIER_B2C"
        | "ATELIER_B2G"
      consumption_mode: "EMPORTER" | "SUR_PLACE"
      delivery_mode: "CLICK_COLLECT" | "CASIER_AUTONOME" | "LIVRAISON"
      doc_type: "TICKET" | "RELEVE" | "DEVIS" | "BL" | "FACTURE"
      equipment_status: "PROJET" | "ACTIF" | "MAINTENANCE"
      equipment_type:
        | "FOUR"
        | "PETRIN"
        | "FROID"
        | "POSTE_ATELIER"
        | "DISTRIBUTEUR"
        | "CASIER"
        | "AUTRE"
      expense_category:
        | "LOYER"
        | "ENERGIE"
        | "ASSURANCE"
        | "HONORAIRES"
        | "MARKETING"
        | "TELECOM"
        | "ENTRETIEN"
        | "REMUNERATION_GERANT"
        | "SALAIRE"
        | "AUTRE"
      financing_mode: "AUTOFINANCEMENT" | "EMPRUNT" | "LEASING"
      funding_kind:
        | "APPORT"
        | "PRET_HONNEUR"
        | "EMPRUNT_BANCAIRE"
        | "SUBVENTION"
      haccp_kind: "RECEPTION" | "TEMPERATURE" | "NETTOYAGE" | "CLOTURE_CAISSE"
      ingredient_kind: "INGREDIENT" | "EMBALLAGE"
      movement_reason:
        | "RECEPTION"
        | "PRODUCTION_ENTREE"
        | "CONSOMMATION"
        | "PERTE_CUISSON"
        | "PERTE_FABRICATION"
        | "VENTE"
        | "TRANSFERT"
        | "INVENTAIRE"
        | "INVENDU_RECYCLE"
        | "INVENDU_OFFERT"
        | "INVENDU_JETE"
        | "CONGELATION"
        | "DECONGELATION"
      order_status:
        | "BROUILLON"
        | "VALIDE"
        | "LIVRE"
        | "FACTURE"
        | "PAYE"
        | "ANNULE"
      payment_method:
        | "ESPECES"
        | "CB"
        | "VIREMENT"
        | "MANDAT_ADMINISTRATIF"
        | "PRELEVEMENT"
      payment_status: "A_PAYER" | "ACOMPTE" | "PAYE" | "A_FACTURER" | "FACTURE"
      pricing_mode: "VITRINE" | "GROSSISTE"
      purchase_unit: "KG" | "L" | "PIECE"
      recipe_kind:
        | "PATON"
        | "COMPOSANT"
        | "PRODUIT_FINI"
        | "COFFRET"
        | "ABONNEMENT"
        | "KIT_ATELIER"
      reseller_category:
        | "SUPERMARCHE"
        | "FROMAGERIE"
        | "CAVE_A_VIN"
        | "CLUB_SPORT"
        | "CINEMA"
        | "ASSOCIATION"
        | "EPICERIE"
        | "AUTRE"
      sales_channel:
        | "BOUTIQUE"
        | "ABONNEMENT"
        | "DISTRIBUTEUR"
        | "REVENDEUR"
        | "ATELIER_B2C"
        | "ATELIER_B2G"
      sales_point_type: "BOUTIQUE" | "DISTRIBUTEUR" | "CASIER" | "REVENDEUR"
      scenario_kind:
        | "PESSIMISTE"
        | "REALISTE"
        | "OPTIMISTE"
        | "PLAN_A"
        | "PLAN_B"
      session_status: "PLANIFIEE" | "CONFIRMEE" | "REALISEE" | "ANNULEE"
      specialty_profile: "LABO_PRODUCTION" | "VENTES_PILOTAGE"
      stock_zone:
        | "RESERVE_SECHE"
        | "FROID_CRU"
        | "SURGELE"
        | "VITRINE"
        | "PREPARATION_ABONNEMENTS"
        | "REASSORT_DISTRIBUTEURS"
        | "EXPEDITION_B2B"
        | "DISTRIBUTEUR_AUTO"
        | "CASIER_AUTONOME"
      sub_frequency: "HEBDO" | "MENSUEL"
      subscription_status: "ACTIF" | "PAUSE" | "RESILIE"
      workshop_pricing: "PAR_PERSONNE" | "FORFAIT"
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
  public: {
    Enums: {
      audience_type: ["B2C", "B2G"],
      bp_lever: [
        "COMPTOIR",
        "VENTE_EN_LIGNE",
        "ABONNEMENT",
        "DISTRIBUTEUR",
        "REVENDEUR",
        "ATELIER_B2C",
        "ATELIER_B2G",
      ],
      consumption_mode: ["EMPORTER", "SUR_PLACE"],
      delivery_mode: ["CLICK_COLLECT", "CASIER_AUTONOME", "LIVRAISON"],
      doc_type: ["TICKET", "RELEVE", "DEVIS", "BL", "FACTURE"],
      equipment_status: ["PROJET", "ACTIF", "MAINTENANCE"],
      equipment_type: [
        "FOUR",
        "PETRIN",
        "FROID",
        "POSTE_ATELIER",
        "DISTRIBUTEUR",
        "CASIER",
        "AUTRE",
      ],
      expense_category: [
        "LOYER",
        "ENERGIE",
        "ASSURANCE",
        "HONORAIRES",
        "MARKETING",
        "TELECOM",
        "ENTRETIEN",
        "REMUNERATION_GERANT",
        "SALAIRE",
        "AUTRE",
      ],
      financing_mode: ["AUTOFINANCEMENT", "EMPRUNT", "LEASING"],
      funding_kind: [
        "APPORT",
        "PRET_HONNEUR",
        "EMPRUNT_BANCAIRE",
        "SUBVENTION",
      ],
      haccp_kind: ["RECEPTION", "TEMPERATURE", "NETTOYAGE", "CLOTURE_CAISSE"],
      ingredient_kind: ["INGREDIENT", "EMBALLAGE"],
      movement_reason: [
        "RECEPTION",
        "PRODUCTION_ENTREE",
        "CONSOMMATION",
        "PERTE_CUISSON",
        "PERTE_FABRICATION",
        "VENTE",
        "TRANSFERT",
        "INVENTAIRE",
        "INVENDU_RECYCLE",
        "INVENDU_OFFERT",
        "INVENDU_JETE",
        "CONGELATION",
        "DECONGELATION",
      ],
      order_status: [
        "BROUILLON",
        "VALIDE",
        "LIVRE",
        "FACTURE",
        "PAYE",
        "ANNULE",
      ],
      payment_method: [
        "ESPECES",
        "CB",
        "VIREMENT",
        "MANDAT_ADMINISTRATIF",
        "PRELEVEMENT",
      ],
      payment_status: ["A_PAYER", "ACOMPTE", "PAYE", "A_FACTURER", "FACTURE"],
      pricing_mode: ["VITRINE", "GROSSISTE"],
      purchase_unit: ["KG", "L", "PIECE"],
      recipe_kind: [
        "PATON",
        "COMPOSANT",
        "PRODUIT_FINI",
        "COFFRET",
        "ABONNEMENT",
        "KIT_ATELIER",
      ],
      reseller_category: [
        "SUPERMARCHE",
        "FROMAGERIE",
        "CAVE_A_VIN",
        "CLUB_SPORT",
        "CINEMA",
        "ASSOCIATION",
        "EPICERIE",
        "AUTRE",
      ],
      sales_channel: [
        "BOUTIQUE",
        "ABONNEMENT",
        "DISTRIBUTEUR",
        "REVENDEUR",
        "ATELIER_B2C",
        "ATELIER_B2G",
      ],
      sales_point_type: ["BOUTIQUE", "DISTRIBUTEUR", "CASIER", "REVENDEUR"],
      scenario_kind: [
        "PESSIMISTE",
        "REALISTE",
        "OPTIMISTE",
        "PLAN_A",
        "PLAN_B",
      ],
      session_status: ["PLANIFIEE", "CONFIRMEE", "REALISEE", "ANNULEE"],
      specialty_profile: ["LABO_PRODUCTION", "VENTES_PILOTAGE"],
      stock_zone: [
        "RESERVE_SECHE",
        "FROID_CRU",
        "SURGELE",
        "VITRINE",
        "PREPARATION_ABONNEMENTS",
        "REASSORT_DISTRIBUTEURS",
        "EXPEDITION_B2B",
        "DISTRIBUTEUR_AUTO",
        "CASIER_AUTONOME",
      ],
      sub_frequency: ["HEBDO", "MENSUEL"],
      subscription_status: ["ACTIF", "PAUSE", "RESILIE"],
      workshop_pricing: ["PAR_PERSONNE", "FORFAIT"],
    },
  },
} as const
