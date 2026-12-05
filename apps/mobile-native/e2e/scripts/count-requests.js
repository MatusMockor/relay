const response = http.get(`${WEB}/__requests?prefix=${encodeURIComponent(PREFIX)}`);
output.requests = json(response.body).count;
