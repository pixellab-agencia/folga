/** Endereço e chave pública do projeto Supabase. Esta chave pode ser pública: quem protege os dados é a regra de acesso em supabase.sql. */
export const NUVEM_URL: string = import.meta.env.VITE_NUVEM_URL ?? 'https://dlefgvnwhxrkocjnmahi.supabase.co'
export const NUVEM_CHAVE: string = import.meta.env.VITE_NUVEM_CHAVE ?? 'sb_publishable_AqRFoklW-kdLQ-ONMwMShA_Ysdk1_NV'
/** Chave pública das notificações (VAPID). A privada fica só nos segredos da função «avisar» no Supabase. */
export const VAPID_PUBLICA: string = import.meta.env.VITE_VAPID_PUBLICA ?? 'BD8FkWNzmxKmVSrYSwCial6H5GV9zslf4WjX-TlS532d1U3uCZdrpy3C1kkfqlMJs0328lial4Zpk-DBx9OdQmY'
