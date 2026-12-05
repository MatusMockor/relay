const response = http.post(`${WEB}/__greenmail/rotate`, { body: '' });
output.rotated = response.status === 204;
