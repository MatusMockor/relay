const response = http.post(`${WEB}/__gate/rotate`, { body: '' });
output.rotated = response.status === 204;
