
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
            "aliados": {
                  Row: {
                    "activo": boolean,"creado_en": string,"id": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"creado_en"?: string,"id"?: string,"nombre": string
                  }
                  Update: {
                    "activo"?: boolean,"creado_en"?: string,"id"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auditoria": {
                  Row: {
                    "accion": string,"antes": Json | null,"despues": Json | null,"fecha": string,"id": number,"motivo": string | null,"registro_id": string,"tabla": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"antes"?: Json | null,"despues"?: Json | null,"fecha"?: string,"id"?: never,"motivo"?: string | null,"registro_id": string,"tabla": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "accion"?: string,"antes"?: Json | null,"despues"?: Json | null,"fecha"?: string,"id"?: never,"motivo"?: string | null,"registro_id"?: string,"tabla"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"cohorte_sedes": {
                  Row: {
                    "cohorte_id": string,"creado_en": string,"id": string,"sede_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cohorte_id": string,"creado_en"?: string,"id"?: string,"sede_id": string
                  }
                  Update: {
                    "cohorte_id"?: string,"creado_en"?: string,"id"?: string,"sede_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cohorte_sedes_cohorte_id_fkey"
      columns: ["cohorte_id"]
isOneToOne: false
      referencedRelation: "cohortes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cohorte_sedes_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    }
                  ]
                },"cohortes": {
                  Row: {
                    "anio": number,"creado_en": string,"estado": Database["public"]['Enums']["estado_cohorte"],"fecha_corte_inicio": string | null,"fecha_fin": string,"fecha_inicio": string,"id": string,"programa_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anio": number,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_cohorte"],"fecha_corte_inicio"?: string | null,"fecha_fin": string,"fecha_inicio": string,"id"?: string,"programa_id": string
                  }
                  Update: {
                    "anio"?: number,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_cohorte"],"fecha_corte_inicio"?: string | null,"fecha_fin"?: string,"fecha_inicio"?: string,"id"?: string,"programa_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cohortes_programa_id_fkey"
      columns: ["programa_id"]
isOneToOne: false
      referencedRelation: "programas"
      referencedColumns: ["id"]
    }
                  ]
                },"grupos": {
                  Row: {
                    "activo": boolean,"codigo": string,"cohorte_id": string,"creado_en": string,"id": string,"sede_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"codigo": string,"cohorte_id": string,"creado_en"?: string,"id"?: string,"sede_id": string
                  }
                  Update: {
                    "activo"?: boolean,"codigo"?: string,"cohorte_id"?: string,"creado_en"?: string,"id"?: string,"sede_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "grupos_cohorte_id_fkey"
      columns: ["cohorte_id"]
isOneToOne: false
      referencedRelation: "cohortes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "grupos_sede_de_la_cohorte"
      columns: ["cohorte_id","sede_id"]
isOneToOne: false
      referencedRelation: "cohorte_sedes"
      referencedColumns: ["cohorte_id","sede_id"]
    },{
      foreignKeyName: "grupos_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    }
                  ]
                },"importaciones": {
                  Row: {
                    "cohorte_id": string,"creado_en": string,"id": string,"inscripciones_creadas": number,"personas_creadas": number,"personas_reutilizadas": number,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cohorte_id": string,"creado_en"?: string,"id"?: string,"inscripciones_creadas"?: number,"personas_creadas"?: number,"personas_reutilizadas"?: number,"usuario_id"?: string | null
                  }
                  Update: {
                    "cohorte_id"?: string,"creado_en"?: string,"id"?: string,"inscripciones_creadas"?: number,"personas_creadas"?: number,"personas_reutilizadas"?: number,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "importaciones_cohorte_id_fkey"
      columns: ["cohorte_id"]
isOneToOne: false
      referencedRelation: "cohortes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "importaciones_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "usuarios"
      referencedColumns: ["id"]
    }
                  ]
                },"inscripciones": {
                  Row: {
                    "aliado_id": string | null,"cohorte_id": string,"creado_en": string,"estado": Database["public"]['Enums']["estado_inscripcion"],"grupo_id": string | null,"id": string,"importacion_id": string | null,"monitor_sede_id": string | null,"persona_id": string,"ruta": Database["public"]['Enums']["ruta_inscripcion"] | null,"sede_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliado_id"?: string | null,"cohorte_id": string,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_inscripcion"],"grupo_id"?: string | null,"id"?: string,"importacion_id"?: string | null,"monitor_sede_id"?: string | null,"persona_id": string,"ruta"?: Database["public"]['Enums']["ruta_inscripcion"] | null,"sede_id": string
                  }
                  Update: {
                    "aliado_id"?: string | null,"cohorte_id"?: string,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_inscripcion"],"grupo_id"?: string | null,"id"?: string,"importacion_id"?: string | null,"monitor_sede_id"?: string | null,"persona_id"?: string,"ruta"?: Database["public"]['Enums']["ruta_inscripcion"] | null,"sede_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inscripciones_aliado_id_fkey"
      columns: ["aliado_id"]
isOneToOne: false
      referencedRelation: "aliados"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_cohorte_id_fkey"
      columns: ["cohorte_id"]
isOneToOne: false
      referencedRelation: "cohortes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_grupo_de_la_sede"
      columns: ["grupo_id","cohorte_id","sede_id"]
isOneToOne: false
      referencedRelation: "grupos"
      referencedColumns: ["id","cohorte_id","sede_id"]
    },{
      foreignKeyName: "inscripciones_importacion_id_fkey"
      columns: ["importacion_id"]
isOneToOne: false
      referencedRelation: "importaciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_monitor_sede_id_fkey"
      columns: ["monitor_sede_id"]
isOneToOne: false
      referencedRelation: "usuarios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "personas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inscripciones_sede_de_la_cohorte"
      columns: ["cohorte_id","sede_id"]
isOneToOne: false
      referencedRelation: "cohorte_sedes"
      referencedColumns: ["cohorte_id","sede_id"]
    },{
      foreignKeyName: "inscripciones_sede_id_fkey"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    }
                  ]
                },"paises": {
                  Row: {
                    "codigo": string,"digitos_celular": number,"id": string,"indicativo": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": string,"digitos_celular": number,"id"?: string,"indicativo": string,"nombre": string
                  }
                  Update: {
                    "codigo"?: string,"digitos_celular"?: number,"id"?: string,"indicativo"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"personas": {
                  Row: {
                    "apellidos": string,"celular": string | null,"celular_alterno": string | null,"correo": string | null,"creado_en": string,"documento_busqueda": string,"fecha_nacimiento": string | null,"genero": Database["public"]['Enums']["genero_persona"] | null,"grado": string | null,"id": string,"institucion": string | null,"nombres": string,"numero_documento": string,"situacion_escolar": Database["public"]['Enums']["situacion_escolar"] | null,"tipo_documento_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "apellidos": string,"celular"?: string | null,"celular_alterno"?: string | null,"correo"?: string | null,"creado_en"?: string,"documento_busqueda"?: never,"fecha_nacimiento"?: string | null,"genero"?: Database["public"]['Enums']["genero_persona"] | null,"grado"?: string | null,"id"?: string,"institucion"?: string | null,"nombres": string,"numero_documento": string,"situacion_escolar"?: Database["public"]['Enums']["situacion_escolar"] | null,"tipo_documento_id": string
                  }
                  Update: {
                    "apellidos"?: string,"celular"?: string | null,"celular_alterno"?: string | null,"correo"?: string | null,"creado_en"?: string,"documento_busqueda"?: never,"fecha_nacimiento"?: string | null,"genero"?: Database["public"]['Enums']["genero_persona"] | null,"grado"?: string | null,"id"?: string,"institucion"?: string | null,"nombres"?: string,"numero_documento"?: string,"situacion_escolar"?: Database["public"]['Enums']["situacion_escolar"] | null,"tipo_documento_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "personas_tipo_documento_id_fkey"
      columns: ["tipo_documento_id"]
isOneToOne: false
      referencedRelation: "tipos_documento"
      referencedColumns: ["id"]
    }
                  ]
                },"programas": {
                  Row: {
                    "activo": boolean,"codigo": string,"creado_en": string,"id": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"codigo": string,"creado_en"?: string,"id"?: string,"nombre": string
                  }
                  Update: {
                    "activo"?: boolean,"codigo"?: string,"creado_en"?: string,"id"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"roles_asignados": {
                  Row: {
                    "activo": boolean,"cohorte_id": string | null,"creado_en": string,"creado_por": string | null,"id": string,"programa_id": string | null,"retirado_en": string | null,"retirado_por": string | null,"rol": Database["public"]['Enums']["rol_plataforma"],"sede_id": string | null,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"cohorte_id"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"programa_id"?: string | null,"retirado_en"?: string | null,"retirado_por"?: string | null,"rol": Database["public"]['Enums']["rol_plataforma"],"sede_id"?: string | null,"usuario_id": string
                  }
                  Update: {
                    "activo"?: boolean,"cohorte_id"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"programa_id"?: string | null,"retirado_en"?: string | null,"retirado_por"?: string | null,"rol"?: Database["public"]['Enums']["rol_plataforma"],"sede_id"?: string | null,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roles_asignados_cohorte_fk"
      columns: ["cohorte_id"]
isOneToOne: false
      referencedRelation: "cohortes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_asignados_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "usuarios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_asignados_programa_fk"
      columns: ["programa_id"]
isOneToOne: false
      referencedRelation: "programas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_asignados_retirado_por_fkey"
      columns: ["retirado_por"]
isOneToOne: false
      referencedRelation: "usuarios"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_asignados_sede_en_cohorte"
      columns: ["cohorte_id","sede_id"]
isOneToOne: false
      referencedRelation: "cohorte_sedes"
      referencedColumns: ["cohorte_id","sede_id"]
    },{
      foreignKeyName: "roles_asignados_sede_fk"
      columns: ["sede_id"]
isOneToOne: false
      referencedRelation: "sedes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "roles_asignados_usuario_id_fkey"
      columns: ["usuario_id"]
isOneToOne: false
      referencedRelation: "usuarios"
      referencedColumns: ["id"]
    }
                  ]
                },"sedes": {
                  Row: {
                    "activo": boolean,"codigo": string,"creado_en": string,"id": string,"nombre": string,"pais_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"codigo": string,"creado_en"?: string,"id"?: string,"nombre": string,"pais_id": string
                  }
                  Update: {
                    "activo"?: boolean,"codigo"?: string,"creado_en"?: string,"id"?: string,"nombre"?: string,"pais_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sedes_pais_id_fkey"
      columns: ["pais_id"]
isOneToOne: false
      referencedRelation: "paises"
      referencedColumns: ["id"]
    }
                  ]
                },"tipos_documento": {
                  Row: {
                    "activo": boolean,"codigo": string,"formato": string,"id": string,"maximo": number,"minimo": number,"nombre": string,"pais_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"codigo": string,"formato": string,"id"?: string,"maximo": number,"minimo": number,"nombre": string,"pais_id": string
                  }
                  Update: {
                    "activo"?: boolean,"codigo"?: string,"formato"?: string,"id"?: string,"maximo"?: number,"minimo"?: number,"nombre"?: string,"pais_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tipos_documento_pais_id_fkey"
      columns: ["pais_id"]
isOneToOne: false
      referencedRelation: "paises"
      referencedColumns: ["id"]
    }
                  ]
                },"usuarios": {
                  Row: {
                    "activo": boolean,"correo": string,"creado_en": string,"desactivado_en": string | null,"id": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"correo": string,"creado_en"?: string,"desactivado_en"?: string | null,"id": string,"nombre": string
                  }
                  Update: {
                    "activo"?: boolean,"correo"?: string,"creado_en"?: string,"desactivado_en"?: string | null,"id"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "buscar_personas":
{ Args: { "p_celulares"?: (string)[],"p_correo"?: string,"p_documento"?: string }; Returns: {
              "apellidos": string,
"celular": string | null,
"celular_alterno": string | null,
"correo": string | null,
"creado_en": string,
"documento_busqueda": string,
"fecha_nacimiento": string | null,
"genero": Database["public"]['Enums']["genero_persona"] | null,
"grado": string | null,
"id": string,
"institucion": string | null,
"nombres": string,
"numero_documento": string,
"situacion_escolar": Database["public"]['Enums']["situacion_escolar"] | null,
"tipo_documento_id": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "personas"
        isOneToOne: false
        isSetofReturn: true
      } },
"cohortes_para_importar":
{ Args: Record<PropertyKey, never>; Returns: {
              "anio": number,"estado": Database["public"]['Enums']["estado_cohorte"],"id": string,"programa": string
            }[]
                           },
"contexto_importacion":
{ Args: { "p_cohorte_id": string }; Returns: Json
                           },
"corregir_documento":
{ Args: { "p_motivo": string,"p_numero_documento": string,"p_persona_id": string,"p_tipo_documento_id": string }; Returns: string
                           },
"crear_cohorte":
{ Args: { "p_anio": number,"p_fecha_corte_inicio"?: string,"p_fecha_fin": string,"p_fecha_inicio": string,"p_programa_id": string,"p_sede_ids": (string)[] }; Returns: string
                           },
"importar_participantes":
{ Args: { "p_cohorte_id": string,"p_filas": Json }; Returns: Json
                           },
"reabrir_cohorte":
{ Args: { "p_cohorte_id": string,"p_motivo": string }; Returns: undefined
                           },
"registrar_intento_ingreso":
{ Args: { "p_correo": string,"p_ip": string,"p_metodo": string }; Returns: boolean
                           },
"verificar_importacion":
{ Args: { "p_cohorte_id": string,"p_filas": Json }; Returns: Json
                           }
          }
          Enums: {
            "estado_cohorte": "planeada"|"en_curso"|"cerrada","estado_inscripcion": "seleccionado"|"activo"|"revocado"|"retirado"|"egresado","genero_persona": "femenino"|"masculino"|"no_binario","rol_plataforma": "superadministrador"|"administrador_programa"|"coordinador"|"monitor_sede"|"monitor_sesion"|"consulta","ruta_inscripcion": "basica"|"avanzada"|"sin_ruta","situacion_escolar": "colegio"|"bachiller"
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
            "estado_cohorte": ["planeada", "en_curso", "cerrada"],"estado_inscripcion": ["seleccionado", "activo", "revocado", "retirado", "egresado"],"genero_persona": ["femenino", "masculino", "no_binario"],"rol_plataforma": ["superadministrador", "administrador_programa", "coordinador", "monitor_sede", "monitor_sesion", "consulta"],"ruta_inscripcion": ["basica", "avanzada", "sin_ruta"],"situacion_escolar": ["colegio", "bachiller"]
          }
        }
} as const
