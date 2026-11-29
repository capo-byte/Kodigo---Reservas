const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

interface RouteContext {
  params: Promise<{ serviceId: string }>;
}

function json(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

/**
 * Puente same-origin para el único PATCH del panel. El CORS del backend admite
 * GET/HEAD/POST, así que el navegador no puede llamar directamente al precio.
 * El token lo envía el navegador; este handler no guarda credenciales y la API
 * sigue validando negocio, sucursal y rol.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const { serviceId } = await context.params;
  const businessId = request.headers.get('x-business-id')?.trim() ?? '';
  const branchId = request.headers.get('x-branch-id')?.trim() ?? '';
  const authorization = request.headers.get('authorization')?.trim() ?? '';

  if (
    !UUID_PATTERN.test(serviceId) ||
    !UUID_PATTERN.test(businessId) ||
    !UUID_PATTERN.test(branchId)
  ) {
    return json(400, 'Identificadores inválidos para actualizar la tarifa.');
  }
  if (!/^Bearer [a-zA-Z0-9_-]{43,128}$/.test(authorization)) {
    return json(401, 'Se requiere un token válido para actualizar la tarifa.');
  }

  const apiUrl = (
    process.env.API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    ''
  ).replace(/\/+$/, '');
  if (!apiUrl) {
    return json(503, 'Falta API_URL o NEXT_PUBLIC_API_URL en el servidor.');
  }

  const body = await request.text();
  if (!body) {
    return json(400, 'Falta el nuevo precio del servicio.');
  }

  try {
    const response = await fetch(
      `${apiUrl}/admin/negocios/${businessId}/sucursales/${branchId}/servicios/${serviceId}/precio`,
      {
        method: 'PATCH',
        cache: 'no-store',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/json',
        },
        body,
      }
    );
    const text = await response.text();
    return new Response(text, {
      status: response.status,
      headers: {
        'Content-Type':
          response.headers.get('content-type') ?? 'application/json',
      },
    });
  } catch {
    return json(
      502,
      'No se pudo conectar con la API. Revisa API_URL y que el backend esté activo.'
    );
  }
}
